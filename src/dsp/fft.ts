import { SignalBuffer, SpectrumData, WindowType } from './types';

export function getWindowCoefficients(size: number, type: WindowType): { win: Float64Array; coherentGain: number } {
  const win = new Float64Array(size);
  let sum = 0;

  for (let n = 0; n < size; n++) {
    let w = 1;
    if (type === 'hann') {
      w = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (size - 1)));
    } else if (type === 'hamming') {
      w = 0.54 - 0.46 * Math.cos((2 * Math.PI * n) / (size - 1));
    } else if (type === 'blackman') {
      const a0 = 0.42;
      const a1 = 0.5;
      const a2 = 0.08;
      w =
        a0 -
        a1 * Math.cos((2 * Math.PI * n) / (size - 1)) +
        a2 * Math.cos((4 * Math.PI * n) / (size - 1));
    }
    win[n] = w;
    sum += w;
  }

  return {
    win,
    coherentGain: sum / size,
  };
}

/**
 * In-place Radix-2 Cooley-Tukey FFT.
 * Length N must be a power of 2.
 */
export function fftInPlace(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  if (n <= 1) return;

  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      const tr = re[i];
      const ti = im[i];
      re[i] = re[j];
      im[i] = im[j];
      re[j] = tr;
      im[j] = ti;
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  const sign = inverse ? 1 : -1;
  for (let size = 2; size <= n; size <<= 1) {
    const halfSize = size >> 1;
    const angleStep = (sign * 2 * Math.PI) / size;
    const wStepRe = Math.cos(angleStep);
    const wStepIm = Math.sin(angleStep);

    for (let start = 0; start < n; start += size) {
      let wRe = 1;
      let wIm = 0;
      for (let k = 0; k < halfSize; k++) {
        const evenIdx = start + k;
        const oddIdx = evenIdx + halfSize;

        const oddRe = re[oddIdx];
        const oddIm = im[oddIdx];

        const tRe = wRe * oddRe - wIm * oddIm;
        const tIm = wRe * oddIm + wIm * oddRe;

        re[oddIdx] = re[evenIdx] - tRe;
        im[oddIdx] = im[evenIdx] - tIm;
        re[evenIdx] += tRe;
        im[evenIdx] += tIm;

        const nextWRe = wRe * wStepRe - wIm * wStepIm;
        wIm = wRe * wStepIm + wIm * wStepRe;
        wRe = nextWRe;
      }
    }
  }

  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

export function computeSpectrum(
  buffer: SignalBuffer,
  fftSize: number,
  windowType: WindowType,
  twoSided: boolean
): SpectrumData {
  const n = fftSize;
  const fs = buffer.sampleRate;
  const { win, coherentGain } = getWindowCoefficients(n, windowType);

  const re = new Float64Array(n);
  const im = new Float64Array(n);

  const avail = Math.min(n, buffer.i.length);
  // Use last avail samples or from start (start ensures transient filters settled if >128, let's take centered/steady-state slice if buffer is larger)
  const startOffset = buffer.i.length > n ? Math.floor((buffer.i.length - n) / 2) : 0;

  for (let k = 0; k < avail; k++) {
    re[k] = buffer.i[startOffset + k] * win[k];
    im[k] = buffer.q[startOffset + k] * win[k];
  }

  fftInPlace(re, im, false);

  const scale = n * coherentGain;
  const minDb = -130;

  const freqs: number[] = [];
  const magsDb: number[] = [];
  const linearPowers: number[] = [];

  if (twoSided || buffer.isComplex) {
    // fftshift: -Fs/2 to +Fs/2
    const half = n >> 1;
    for (let idx = 0; idx < n; idx++) {
      const bin = (idx + half) % n;
      const freq = ((idx - half) * fs) / n;
      const mag = Math.hypot(re[bin], im[bin]) / scale;
      const db = Math.max(minDb, 20 * Math.log10(Math.max(mag, 1e-12)));
      freqs.push(freq);
      magsDb.push(db);
      linearPowers.push(mag * mag);
    }
  } else {
    // Single-sided: 0 to Fs/2
    const half = n >> 1;
    for (let bin = 0; bin <= half; bin++) {
      const freq = (bin * fs) / n;
      const factor = bin === 0 || bin === half ? 1 : 2;
      const mag = (factor * Math.hypot(re[bin], im[bin])) / scale;
      const db = Math.max(minDb, 20 * Math.log10(Math.max(mag, 1e-12)));
      freqs.push(freq);
      magsDb.push(db);
      linearPowers.push(mag * mag);
    }
  }

  let peakDb = -Infinity;
  let peakFreq = 0;
  let totalLinearPower = 0;

  for (let k = 0; k < magsDb.length; k++) {
    if (magsDb[k] > peakDb) {
      peakDb = magsDb[k];
      peakFreq = freqs[k];
    }
    totalLinearPower += linearPowers[k];
  }

  // Median dB as noise floor estimate
  const sortedDb = [...magsDb].sort((a, b) => a - b);
  const noiseFloorDb = sortedDb[Math.floor(sortedDb.length * 0.35)] ?? minDb;

  // 99% Occupied Bandwidth
  let obw99Hz = 0;
  if (totalLinearPower > 1e-18) {
    let cum = 0;
    let lowFreq = freqs[0];
    let highFreq = freqs[freqs.length - 1];
    let foundLow = false;
    for (let k = 0; k < linearPowers.length; k++) {
      cum += linearPowers[k];
      const frac = cum / totalLinearPower;
      if (!foundLow && frac >= 0.005) {
        lowFreq = freqs[k];
        foundLow = true;
      }
      if (frac >= 0.995) {
        highFreq = freqs[k];
        break;
      }
    }
    obw99Hz = Math.max(0, highFreq - lowFreq);
  }

  const totalPowerDb = 10 * Math.log10(Math.max(totalLinearPower, 1e-13));

  return {
    freqs,
    magsDb,
    peakFreq,
    peakDb: isFinite(peakDb) ? peakDb : minDb,
    noiseFloorDb,
    obw99Hz,
    totalPowerDb,
    isComplex: buffer.isComplex,
  };
}
