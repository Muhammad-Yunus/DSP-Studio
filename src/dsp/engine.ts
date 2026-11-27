import { computeSpectrum, fftInPlace } from './fft';
import {
  ConstellationData,
  ConstellationPoint,
  FlowEdge,
  FlowNode,
  NodeMetrics,
  NodeSimResult,
  SignalBuffer,
  SimulationConfig,
  SimulationResult,
} from './types';

interface InternalBuffer extends SignalBuffer {
  ofdmFftN?: number;
  ofdmCpLen?: number;
  ofdmActiveHalf?: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianPair(rng: () => number): [number, number] {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  const r = Math.sqrt(-2 * Math.log(u1));
  const theta = 2 * Math.PI * u2;
  return [r * Math.cos(theta), r * Math.sin(theta)];
}

function createZeroBuffer(n: number, fs: number): InternalBuffer {
  return {
    i: new Float64Array(n),
    q: new Float64Array(n),
    sampleRate: fs,
    isComplex: false,
  };
}

function cloneMeta(src: InternalBuffer, i: Float64Array, q: Float64Array, isComplex?: boolean): InternalBuffer {
  return {
    i,
    q,
    sampleRate: src.sampleRate,
    isComplex: isComplex ?? src.isComplex,
    modOrder: src.modOrder,
    sps: src.sps,
    symbolOffset: src.symbolOffset,
    ofdmFftN: src.ofdmFftN,
    ofdmCpLen: src.ofdmCpLen,
    ofdmActiveHalf: src.ofdmActiveHalf,
  };
}

function getIdealGrid(modOrder: number): { i: number; q: number }[] {
  const grid: { i: number; q: number }[] = [];
  if (modOrder === 2) {
    grid.push({ i: -1, q: 0 }, { i: 1, q: 0 });
    return grid;
  }
  const side = Math.round(Math.sqrt(modOrder));
  if (side * side !== modOrder) {
    grid.push({ i: -1, q: -1 }, { i: -1, q: 1 }, { i: 1, q: -1 }, { i: 1, q: 1 });
  } else {
    const levels: number[] = [];
    for (let k = 0; k < side; k++) {
      levels.push(2 * k - (side - 1));
    }
    let avgPow = 0;
    for (const x of levels) {
      for (const y of levels) {
        avgPow += x * x + y * y;
      }
    }
    avgPow /= levels.length * levels.length;
    const scale = 1 / Math.sqrt(avgPow);
    for (const x of levels) {
      for (const y of levels) {
        grid.push({ i: x * scale, q: y * scale });
      }
    }
    return grid;
  }
  const norm = 1 / Math.sqrt(2);
  return grid.map((p) => ({ i: p.i * norm, q: p.q * norm }));
}

function buildRrcTaps(sps: number, alpha: number, spanSymbols: number): Float64Array {
  const halfLen = Math.floor((spanSymbols * sps) / 2);
  const len = halfLen * 2 + 1;
  const taps = new Float64Array(len);

  for (let idx = 0; idx < len; idx++) {
    const n = idx - halfLen;
    const t = n / sps;
    if (n === 0) {
      taps[idx] = 1 - alpha + (4 * alpha) / Math.PI;
    } else if (alpha > 0 && Math.abs(Math.abs(4 * alpha * t) - 1) < 1e-6) {
      const term1 = (1 + 2 / Math.PI) * Math.sin(Math.PI / (4 * alpha));
      const term2 = (1 - 2 / Math.PI) * Math.cos(Math.PI / (4 * alpha));
      taps[idx] = (alpha / Math.SQRT2) * (term1 + term2);
    } else {
      const piT = Math.PI * t;
      const num = Math.sin(piT * (1 - alpha)) + 4 * alpha * t * Math.cos(piT * (1 + alpha));
      const den = piT * (1 - Math.pow(4 * alpha * t, 2));
      taps[idx] = den !== 0 ? num / den : 0;
    }
  }

  let energy = 0;
  for (let k = 0; k < len; k++) energy += taps[k] * taps[k];
  const norm = Math.sqrt(energy) || 1;
  for (let k = 0; k < len; k++) taps[k] /= norm;
  return taps;
}

function buildWindowedSinc(
  tapsCount: number,
  fcNorm: number,
  windowType: string
): Float64Array {
  const nTaps = tapsCount % 2 === 0 ? tapsCount + 1 : tapsCount;
  const half = (nTaps - 1) / 2;
  const h = new Float64Array(nTaps);
  const fc = Math.max(0.001, Math.min(0.495, fcNorm));

  let sum = 0;
  for (let i = 0; i < nTaps; i++) {
    const n = i - half;
    const sinc = n === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * n) / (Math.PI * n);
    let w = 1;
    if (windowType === 'hamming') {
      w = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (nTaps - 1));
    } else if (windowType === 'hann') {
      w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (nTaps - 1)));
    } else {
      w =
        0.42 -
        0.5 * Math.cos((2 * Math.PI * i) / (nTaps - 1)) +
        0.08 * Math.cos((4 * Math.PI * i) / (nTaps - 1));
    }
    h[i] = sinc * w;
    sum += h[i];
  }
  if (Math.abs(sum) > 1e-12) {
    for (let i = 0; i < nTaps; i++) h[i] /= sum;
  }
  return h;
}

function convolveCausalCentered(
  src: InternalBuffer,
  h: Float64Array
): InternalBuffer {
  const len = src.i.length;
  const m = h.length;
  const delay = Math.floor(m / 2);
  const outI = new Float64Array(len);
  const outQ = new Float64Array(len);

  for (let n = 0; n < len; n++) {
    let accI = 0;
    let accQ = 0;
    for (let k = 0; k < m; k++) {
      const idx = n - k + delay;
      if (idx >= 0 && idx < len) {
        const coeff = h[k];
        accI += src.i[idx] * coeff;
        accQ += src.q[idx] * coeff;
      }
    }
    outI[n] = accI;
    outQ[n] = accQ;
  }
  return cloneMeta(src, outI, outQ);
}

function computeConstellation(buf: InternalBuffer): ConstellationData {
  const modOrder = buf.modOrder ?? 4;
  const idealGrid = getIdealGrid(modOrder);
  const rawSamples: { i: number; q: number }[] = [];

  if (buf.ofdmFftN && buf.ofdmActiveHalf !== undefined) {
    // Coherent OFDM subcarrier demodulation across symbol frames
    const fftN = buf.ofdmFftN;
    const cpLen = buf.ofdmCpLen ?? 0;
    const symLen = fftN + cpLen;
    const activeHalf = buf.ofdmActiveHalf;
    const numSyms = Math.floor(buf.i.length / symLen);

    for (let s = 0; s < numSyms && rawSamples.length < 400; s++) {
      const start = s * symLen + cpLen;
      const re = new Float64Array(fftN);
      const im = new Float64Array(fftN);
      for (let k = 0; k < fftN; k++) {
        re[k] = buf.i[start + k];
        im[k] = buf.q[start + k];
      }
      fftInPlace(re, im, false);
      const scale = Math.sqrt(fftN);
      for (let k = 1; k <= activeHalf; k++) {
        rawSamples.push({ i: re[k] / scale, q: im[k] / scale });
        rawSamples.push({ i: re[fftN - k] / scale, q: im[fftN - k] / scale });
      }
    }
  } else if (buf.sps && buf.sps > 1) {
    const sps = buf.sps;
    const start = Math.max(sps * 4, buf.symbolOffset ?? 0);
    const end = buf.i.length - sps * 4;
    for (let n = start; n < end && rawSamples.length < 400; n += sps) {
      rawSamples.push({ i: buf.i[n], q: buf.q[n] });
    }
  } else {
    const step = Math.max(1, Math.floor(buf.i.length / 320));
    for (let n = 0; n < buf.i.length && rawSamples.length < 320; n += step) {
      rawSamples.push({ i: buf.i[n], q: buf.q[n] });
    }
  }

  if (rawSamples.length === 0) {
    return {
      points: [],
      idealGrid,
      evmPercent: 0,
      evmDb: -60,
      merDb: 60,
      modOrder,
    };
  }

  // Normalize average symbol power to 1.0
  let avgPow = 0;
  for (const p of rawSamples) {
    avgPow += p.i * p.i + p.q * p.q;
  }
  avgPow /= rawSamples.length;
  const normFactor = avgPow > 1e-12 ? 1 / Math.sqrt(avgPow) : 1;

  const points: ConstellationPoint[] = [];
  let errPowSum = 0;
  let refPowSum = 0;

  for (const p of rawSamples) {
    const ni = p.i * normFactor;
    const nq = p.q * normFactor;

    let best = idealGrid[0];
    let bestDist = Infinity;
    for (const g of idealGrid) {
      const di = ni - g.i;
      const dq = nq - g.q;
      const d = di * di + dq * dq;
      if (d < bestDist) {
        bestDist = d;
        best = g;
      }
    }

    points.push({
      i: ni,
      q: nq,
      idealI: best.i,
      idealQ: best.q,
    });
    errPowSum += bestDist;
    refPowSum += best.i * best.i + best.q * best.q;
  }

  const evmRatio = refPowSum > 1e-12 ? Math.sqrt(errPowSum / refPowSum) : 0;
  const evmPercent = evmRatio * 100;
  const evmDb = 20 * Math.log10(Math.max(evmRatio, 1e-4));
  const merDb = -evmDb;

  return {
    points,
    idealGrid,
    evmPercent,
    evmDb,
    merDb,
    modOrder,
  };
}

function computeMetrics(
  buf: InternalBuffer,
  spectrumPeakFreq: number,
  spectrumPeakDb: number,
  obw99Hz: number,
  constellation: ConstellationData
): NodeMetrics {
  const n = buf.i.length;
  let sumSq = 0;
  let peakSq = 0;
  for (let k = 0; k < n; k++) {
    const p = buf.i[k] * buf.i[k] + buf.q[k] * buf.q[k];
    sumSq += p;
    if (p > peakSq) peakSq = p;
  }
  const meanSq = sumSq / Math.max(1, n);
  const rms = Math.sqrt(meanSq);
  const peak = Math.sqrt(peakSq);
  const paprDb = meanSq > 1e-16 ? 10 * Math.log10(peakSq / meanSq) : 0;

  const hasMod = Boolean(buf.modOrder || buf.ofdmFftN);
  return {
    rms,
    peak,
    paprDb,
    peakFreqHz: spectrumPeakFreq,
    peakDb: spectrumPeakDb,
    obw99Hz,
    evmPercent: hasMod ? constellation.evmPercent : undefined,
    merDb: hasMod ? constellation.merDb : undefined,
  };
}

export function runDspSimulation(
  nodes: FlowNode[],
  edges: FlowEdge[],
  config: SimulationConfig,
  runCount: number
): SimulationResult {
  const t0 = performance.now();
  const fs = config.sampleRate;
  const n = config.numSamples;

  const nodeMap = new Map<string, FlowNode>();
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();

  for (const node of nodes) {
    nodeMap.set(node.id, node);
    inDegree.set(node.id, 0);
    adj.set(node.id, []);
  }

  for (const edge of edges) {
    if (!nodeMap.has(edge.fromNodeId) || !nodeMap.has(edge.toNodeId)) continue;
    adj.get(edge.fromNodeId)!.push(edge.toNodeId);
    inDegree.set(edge.toNodeId, (inDegree.get(edge.toNodeId) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const order: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    order.push(curr);
    for (const next of adj.get(curr) ?? []) {
      const newDeg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, newDeg);
      if (newDeg === 0) queue.push(next);
    }
  }

  if (order.length !== nodes.length) {
    return {
      success: false,
      error: 'Feedback loop detected in signal flow graph. Remove cyclic wires to run simulation.',
      executionOrder: order,
      nodeResults: {},
      elapsedMs: performance.now() - t0,
      runCount,
    };
  }

  // Incoming edges lookup: `${nodeId}:${portId}` -> fromNodeId
  const inputEdgeMap = new Map<string, string>();
  for (const e of edges) {
    inputEdgeMap.set(`${e.toNodeId}:${e.toPortId}`, e.fromNodeId);
  }

  const nodeBuffers = new Map<string, InternalBuffer>();
  const nodeResults: Record<string, NodeSimResult> = {};

  const getInput = (nodeId: string, portId = 'in'): InternalBuffer | null => {
    const srcId = inputEdgeMap.get(`${nodeId}:${portId}`);
    if (!srcId) return null;
    return nodeBuffers.get(srcId) ?? null;
  };

  for (let idx = 0; idx < order.length; idx++) {
    const nodeId = order[idx];
    const node = nodeMap.get(nodeId)!;
    const p = node.params;
    const rng = mulberry32(1337 + config.seedOffset * 7919 + idx * 101);
    let out: InternalBuffer = createZeroBuffer(n, fs);

    switch (node.type) {
      case 'sine_osc': {
        const freq = Number(p.freq ?? 2000);
        const amp = Number(p.amp ?? 1);
        const phase = (Number(p.phase ?? 0) * Math.PI) / 180;
        const isComplex = String(p.complex ?? 'real') === 'complex';
        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        for (let k = 0; k < n; k++) {
          const arg = (2 * Math.PI * freq * k) / fs + phase;
          outI[k] = amp * Math.cos(arg);
          outQ[k] = isComplex ? amp * Math.sin(arg) : 0;
        }
        out = { i: outI, q: outQ, sampleRate: fs, isComplex };
        break;
      }

      case 'multi_tone': {
        const f1 = Number(p.f1 ?? 1200);
        const a1 = Number(p.a1 ?? 1);
        const f2 = Number(p.f2 ?? 5500);
        const a2 = Number(p.a2 ?? 0.7);
        const f3 = Number(p.f3 ?? 10500);
        const a3 = Number(p.a3 ?? 0.5);
        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        for (let k = 0; k < n; k++) {
          const t = k / fs;
          outI[k] =
            a1 * Math.cos(2 * Math.PI * f1 * t) +
            a2 * Math.cos(2 * Math.PI * f2 * t) +
            a3 * Math.cos(2 * Math.PI * f3 * t);
        }
        out = { i: outI, q: outQ, sampleRate: fs, isComplex: false };
        break;
      }

      case 'chirp_gen': {
        const fStart = Number(p.fStart ?? 200);
        const fStop = Number(p.fStop ?? 18000);
        const amp = Number(p.amp ?? 1);
        const dur = n / fs;
        const slope = (fStop - fStart) / dur;
        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        for (let k = 0; k < n; k++) {
          const t = k / fs;
          const phase = 2 * Math.PI * (fStart * t + 0.5 * slope * t * t);
          outI[k] = amp * Math.cos(phase);
        }
        out = { i: outI, q: outQ, sampleRate: fs, isComplex: false };
        break;
      }

      case 'square_gen': {
        const freq = Math.max(1, Number(p.freq ?? 1000));
        const duty = Math.max(0.05, Math.min(0.95, Number(p.duty ?? 50) / 100));
        const amp = Number(p.amp ?? 1);
        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        for (let k = 0; k < n; k++) {
          const cyc = ((k * freq) / fs) % 1;
          outI[k] = cyc < duty ? amp : -amp;
        }
        out = { i: outI, q: outQ, sampleRate: fs, isComplex: false };
        break;
      }

      case 'noise_gen': {
        const rms = Number(p.rms ?? 0.2);
        const isComplex = String(p.complex ?? 'complex') === 'complex';
        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        const scale = isComplex ? rms / Math.SQRT2 : rms;
        for (let k = 0; k < n; k++) {
          const [g1, g2] = gaussianPair(rng);
          outI[k] = g1 * scale;
          outQ[k] = isComplex ? g2 * scale : 0;
        }
        out = { i: outI, q: outQ, sampleRate: fs, isComplex };
        break;
      }

      case 'qam_tx': {
        const modOrder = Number(p.modOrder ?? 16);
        const sps = Math.max(2, Math.round(Number(p.sps ?? 6)));
        const rolloff = Math.max(0.05, Math.min(0.95, Number(p.rolloff ?? 0.35)));
        const amp = Number(p.amp ?? 1);
        const grid = getIdealGrid(modOrder);

        const symI = new Float64Array(n);
        const symQ = new Float64Array(n);
        for (let k = 0; k < n; k += sps) {
          const sym = grid[Math.floor(rng() * grid.length)];
          symI[k] = sym.i * amp * Math.sqrt(sps);
          symQ[k] = sym.q * amp * Math.sqrt(sps);
        }

        const taps = buildRrcTaps(sps, rolloff, 8);
        const raw: InternalBuffer = {
          i: symI,
          q: symQ,
          sampleRate: fs,
          isComplex: true,
          modOrder,
          sps,
          symbolOffset: 0,
        };
        out = convolveCausalCentered(raw, taps);
        break;
      }

      case 'ofdm_tx': {
        const fftN = Number(p.fftN ?? 128);
        const occRatio = Math.max(0.15, Math.min(0.9, Number(p.occupiedRatio ?? 55) / 100));
        const cpLen = Math.max(0, Math.round(Number(p.cpLen ?? 16)));
        const modOrder = Number(p.modOrder ?? 16);
        const amp = Number(p.amp ?? 1);

        const grid = getIdealGrid(modOrder);
        const activeHalf = Math.max(2, Math.floor((fftN * occRatio) / 2));
        const symLen = fftN + cpLen;
        const numSyms = Math.ceil(n / symLen);

        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);

        // Normalize IFFT output so RMS ~ amp
        const activeCount = activeHalf * 2;
        const scale = (amp * fftN) / Math.sqrt(Math.max(1, activeCount));

        for (let s = 0; s < numSyms; s++) {
          const re = new Float64Array(fftN);
          const im = new Float64Array(fftN);
          for (let k = 1; k <= activeHalf; k++) {
            const symPos = grid[Math.floor(rng() * grid.length)];
            const symNeg = grid[Math.floor(rng() * grid.length)];
            re[k] = symPos.i * scale;
            im[k] = symPos.q * scale;
            re[fftN - k] = symNeg.i * scale;
            im[fftN - k] = symNeg.q * scale;
          }
          fftInPlace(re, im, true);

          const base = s * symLen;
          // Copy CP
          for (let c = 0; c < cpLen; c++) {
            const outIdx = base + c;
            if (outIdx < n) {
              const srcIdx = fftN - cpLen + c;
              outI[outIdx] = re[srcIdx];
              outQ[outIdx] = im[srcIdx];
            }
          }
          // Copy body
          for (let k = 0; k < fftN; k++) {
            const outIdx = base + cpLen + k;
            if (outIdx < n) {
              outI[outIdx] = re[k];
              outQ[outIdx] = im[k];
            }
          }
        }

        out = {
          i: outI,
          q: outQ,
          sampleRate: fs,
          isComplex: true,
          modOrder,
          ofdmFftN: fftN,
          ofdmCpLen: cpLen,
          ofdmActiveHalf: activeHalf,
        };
        break;
      }

      case 'fir_lowpass': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const cutoff = Number(p.cutoff ?? 3500);
        const taps = Number(p.taps ?? 63);
        const win = String(p.window ?? 'blackman');
        const h = buildWindowedSinc(taps, cutoff / fs, win);
        out = convolveCausalCentered(src, h);
        break;
      }

      case 'fir_highpass': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const cutoff = Number(p.cutoff ?? 4000);
        const taps = Number(p.taps ?? 63);
        const lpf = buildWindowedSinc(taps, cutoff / fs, 'blackman');
        const hpf = new Float64Array(lpf.length);
        const mid = (lpf.length - 1) / 2;
        for (let k = 0; k < lpf.length; k++) {
          hpf[k] = k === mid ? 1 - lpf[k] : -lpf[k];
        }
        out = convolveCausalCentered(src, hpf);
        break;
      }

      case 'fir_bandpass': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const fLow = Number(p.fLow ?? 5000);
        const fHigh = Math.max(fLow + 200, Number(p.fHigh ?? 11000));
        const taps = Number(p.taps ?? 75);
        const lpHigh = buildWindowedSinc(taps, fHigh / fs, 'blackman');
        const lpLow = buildWindowedSinc(taps, fLow / fs, 'blackman');
        const bpf = new Float64Array(lpHigh.length);
        for (let k = 0; k < lpHigh.length; k++) {
          bpf[k] = lpHigh[k] - lpLow[k];
        }
        out = convolveCausalCentered(src, bpf);
        break;
      }

      case 'fir_notch': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const fc = Number(p.fCenter ?? 5500);
        const bw = Number(p.bandwidth ?? 1600);
        const taps = Number(p.taps ?? 75);
        const fLow = Math.max(100, fc - bw / 2);
        const fHigh = Math.min(fs * 0.48, fc + bw / 2);
        const lpHigh = buildWindowedSinc(taps, fHigh / fs, 'blackman');
        const lpLow = buildWindowedSinc(taps, fLow / fs, 'blackman');
        const notch = new Float64Array(lpHigh.length);
        const mid = (lpHigh.length - 1) / 2;
        for (let k = 0; k < lpHigh.length; k++) {
          const bp = lpHigh[k] - lpLow[k];
          notch[k] = k === mid ? 1 - bp : -bp;
        }
        out = convolveCausalCentered(src, notch);
        break;
      }

      case 'rrc_filter': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const sps = Math.max(2, Math.round(Number(p.sps ?? 6)));
        const rolloff = Math.max(0.05, Math.min(0.95, Number(p.rolloff ?? 0.35)));
        const span = Math.max(4, Math.round(Number(p.span ?? 8)));
        const h = buildRrcTaps(sps, rolloff, span);
        out = convolveCausalCentered(src, h);
        break;
      }

      case 'moving_avg': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const lenM = Math.max(2, Math.round(Number(p.length ?? 8)));
        const h = new Float64Array(lenM).fill(1 / lenM);
        out = convolveCausalCentered(src, h);
        break;
      }

      case 'mixer_nco': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const loFreq = Number(p.loFreq ?? 8000);
        const mode = String(p.mode ?? 'complex');
        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        const isComplex = mode === 'complex' ? true : src.isComplex;

        for (let k = 0; k < n; k++) {
          const arg = (2 * Math.PI * loFreq * k) / fs;
          const c = Math.cos(arg);
          const s = Math.sin(arg);
          if (mode === 'complex') {
            outI[k] = src.i[k] * c - src.q[k] * s;
            outQ[k] = src.i[k] * s + src.q[k] * c;
          } else {
            outI[k] = src.i[k] * c;
            outQ[k] = src.q[k] * c;
          }
        }
        out = cloneMeta(src, outI, outQ, isComplex);
        break;
      }

      case 'awgn_channel': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const snrDb = Number(p.snrDb ?? 22);
        let sigPow = 0;
        for (let k = 0; k < n; k++) {
          sigPow += src.i[k] * src.i[k] + src.q[k] * src.q[k];
        }
        sigPow = Math.max(1e-12, sigPow / n);
        const noisePow = sigPow / Math.pow(10, snrDb / 10);
        const sigma = src.isComplex ? Math.sqrt(noisePow / 2) : Math.sqrt(noisePow);

        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        for (let k = 0; k < n; k++) {
          const [g1, g2] = gaussianPair(rng);
          outI[k] = src.i[k] + g1 * sigma;
          outQ[k] = src.isComplex ? src.q[k] + g2 * sigma : 0;
        }
        out = cloneMeta(src, outI, outQ);
        break;
      }

      case 'pa_nonlinear': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const driveDb = Number(p.driveDb ?? 7.5);
        const satLevel = Math.max(0.1, Number(p.satLevel ?? 1.0));
        const amPmRad = (Number(p.amPmDeg ?? 6) * Math.PI) / 180;
        const drive = Math.pow(10, driveDb / 20);

        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        // Smooth Rapp/tanh AM-AM + AM-PM distortion
        for (let k = 0; k < n; k++) {
          const xi = src.i[k] * drive;
          const xq = src.q[k] * drive;
          const r = Math.hypot(xi, xq);
          if (r > 1e-12) {
            const pNorm = 2.0;
            const rOut = r / Math.pow(1 + Math.pow(r / satLevel, 2 * pNorm), 1 / (2 * pNorm));
            const gain = rOut / (r * drive);
            const phi = amPmRad * Math.min(2, (r / satLevel) * (r / satLevel));
            const cosP = Math.cos(phi);
            const sinP = Math.sin(phi);
            const si = xi * gain;
            const sq = xq * gain;
            if (src.isComplex) {
              outI[k] = si * cosP - sq * sinP;
              outQ[k] = si * sinP + sq * cosP;
            } else {
              outI[k] = si;
              outQ[k] = 0;
            }
          }
        }
        out = cloneMeta(src, outI, outQ);
        break;
      }

      case 'phase_noise_cfo': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const cfoHz = Number(p.cfoHz ?? 0);
        const staticRad = (Number(p.phaseDeg ?? 12) * Math.PI) / 180;
        const jitterRad = (Number(p.jitterDeg ?? 2.5) * Math.PI) / 180;

        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        let walk = 0;
        for (let k = 0; k < n; k++) {
          const [g1] = gaussianPair(rng);
          walk = 0.985 * walk + g1 * jitterRad * 0.35;
          const phi = staticRad + (2 * Math.PI * cfoHz * k) / fs + walk;
          const c = Math.cos(phi);
          const s = Math.sin(phi);
          outI[k] = src.i[k] * c - src.q[k] * s;
          outQ[k] = src.isComplex ? src.i[k] * s + src.q[k] * c : 0;
        }
        out = cloneMeta(src, outI, outQ);
        break;
      }

      case 'multipath_channel': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const delaySmp = Math.max(1, Math.round(Number(p.delaySamples ?? 6)));
        const echoGain = Number(p.echoGain ?? 0.65);
        const echoRad = (Number(p.echoPhase ?? 180) * Math.PI) / 180;
        const gRe = echoGain * Math.cos(echoRad);
        const gIm = src.isComplex ? echoGain * Math.sin(echoRad) : 0;

        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        for (let k = 0; k < n; k++) {
          let ri = src.i[k];
          let rq = src.q[k];
          if (k >= delaySmp) {
            const di = src.i[k - delaySmp];
            const dq = src.q[k - delaySmp];
            ri += di * gRe - dq * gIm;
            rq += di * gIm + dq * gRe;
          }
          outI[k] = ri;
          outQ[k] = rq;
        }
        out = cloneMeta(src, outI, outQ);
        break;
      }

      case 'gain_block': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const gainDb = Number(p.gainDb ?? 0);
        const invert = Boolean(p.invert);
        const scale = Math.pow(10, gainDb / 20) * (invert ? -1 : 1);
        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        for (let k = 0; k < n; k++) {
          outI[k] = src.i[k] * scale;
          outQ[k] = src.q[k] * scale;
        }
        out = cloneMeta(src, outI, outQ);
        break;
      }

      case 'adder_2': {
        const a = getInput(nodeId, 'a');
        const b = getInput(nodeId, 'b');
        const wA = Number(p.weightA ?? 1);
        const wB = Number(p.weightB ?? 1);
        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        for (let k = 0; k < n; k++) {
          outI[k] = (a ? a.i[k] * wA : 0) + (b ? b.i[k] * wB : 0);
          outQ[k] = (a ? a.q[k] * wA : 0) + (b ? b.q[k] * wB : 0);
        }
        const ref = a ?? b;
        out = ref
          ? cloneMeta(ref, outI, outQ, Boolean(a?.isComplex || b?.isComplex))
          : { i: outI, q: outQ, sampleRate: fs, isComplex: false };
        break;
      }

      case 'multiplier_2': {
        const a = getInput(nodeId, 'a');
        const b = getInput(nodeId, 'b');
        const scale = Number(p.scale ?? 1);
        if (!a || !b) {
          out = createZeroBuffer(n, fs);
          break;
        }
        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        const isComplex = a.isComplex || b.isComplex;
        for (let k = 0; k < n; k++) {
          outI[k] = (a.i[k] * b.i[k] - a.q[k] * b.q[k]) * scale;
          outQ[k] = isComplex ? (a.i[k] * b.q[k] + a.q[k] * b.i[k]) * scale : 0;
        }
        out = cloneMeta(a, outI, outQ, isComplex);
        break;
      }

      case 'delay_block': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        const d = Math.max(0, Math.round(Number(p.samples ?? 4)));
        const outI = new Float64Array(n);
        const outQ = new Float64Array(n);
        for (let k = d; k < n; k++) {
          outI[k] = src.i[k - d];
          outQ[k] = src.q[k - d];
        }
        out = cloneMeta(src, outI, outQ);
        if (out.symbolOffset !== undefined) {
          out.symbolOffset += d;
        }
        break;
      }

      case 'spectrum_sink':
      case 'scope_sink':
      case 'constellation_sink': {
        const src = getInput(nodeId, 'in');
        if (!src) break;
        out = cloneMeta(src, new Float64Array(src.i), new Float64Array(src.q));
        break;
      }

      default:
        break;
    }

    nodeBuffers.set(nodeId, out);

    const spectrum = computeSpectrum(out, config.fftSize, config.windowType, config.twoSidedSpectrum);
    const constellation = computeConstellation(out);
    const metrics = computeMetrics(out, spectrum.peakFreq, spectrum.peakDb, spectrum.obw99Hz, constellation);

    nodeResults[nodeId] = {
      nodeId,
      buffer: out,
      spectrum,
      constellation,
      metrics,
    };
  }

  return {
    success: true,
    executionOrder: order,
    nodeResults,
    elapsedMs: performance.now() - t0,
    runCount,
  };
}
