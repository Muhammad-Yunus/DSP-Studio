import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { BLOCK_MAP } from '../dsp/blocks';
import { FlowNode, NodeSimResult } from '../dsp/types';

export type AnalyzerViewMode = 'split' | 'spectrum' | 'waveform' | 'constellation';

interface SignalAnalyzerProps {
  nodes: FlowNode[];
  probeAId: string | null;
  probeBId: string | null;
  results: Record<string, NodeSimResult>;
  onChangeProbeA: (id: string) => void;
  onChangeProbeB: (id: string | null) => void;
}

function formatFreqLabel(hz: number): string {
  const abs = Math.abs(hz);
  if (abs >= 1000) return `${(hz / 1000).toFixed(1)}k`;
  return `${Math.round(hz)}`;
}

function formatFreqDetailed(hz: number): string {
  const abs = Math.abs(hz);
  if (abs >= 1000) return `${(hz / 1000).toFixed(3)} kHz`;
  return `${hz.toFixed(1)} Hz`;
}

export const SignalAnalyzer: React.FC<SignalAnalyzerProps> = ({
  nodes,
  probeAId,
  probeBId,
  results,
  onChangeProbeA,
  onChangeProbeB,
}) => {
  const [viewMode, setViewMode] = useState<AnalyzerViewMode>('split');
  const [expanded, setExpanded] = useState(false);
  const [dbFloor, setDbFloor] = useState(-110);
  const [waveRange, setWaveRange] = useState<{ start: number; end: number }>({ start: 0, end: 0.25 });
  const [waveChannel, setWaveChannel] = useState<'iq' | 'i' | 'env'>('iq');

  const resA = probeAId ? results[probeAId] : undefined;
  const resB = probeBId ? results[probeBId] : undefined;

  const totalWaveSamples = resA?.buffer.i.length ?? 4096;
  const minWaveSpan = Math.min(1, 32 / Math.max(32, totalWaveSamples));

  const handleZoomWave = useCallback(
    (factor: number, anchorNorm = 0.5) => {
      setWaveRange((prev) => {
        const span = prev.end - prev.start;
        const newSpan = Math.max(minWaveSpan, Math.min(1, span / factor));
        const anchor = prev.start + anchorNorm * span;
        let newStart = anchor - anchorNorm * newSpan;
        newStart = Math.max(0, Math.min(1 - newSpan, newStart));
        return { start: newStart, end: newStart + newSpan };
      });
    },
    [minWaveSpan]
  );

  const handlePanWave = useCallback((newStart: number) => {
    setWaveRange((prev) => {
      const span = prev.end - prev.start;
      const clampedStart = Math.max(0, Math.min(1 - span, newStart));
      return { start: clampedStart, end: clampedStart + span };
    });
  }, []);

  const handleResetWaveZoom = useCallback(() => {
    setWaveRange({ start: 0, end: 1 });
  }, []);

  const currentWaveZoom = 1 / Math.max(0.001, waveRange.end - waveRange.start);

  const getNodeName = (id: string | null) => {
    if (!id) return 'None';
    const n = nodes.find((x) => x.id === id);
    if (!n) return 'Unknown';
    return n.label || BLOCK_MAP[n.type]?.name || n.type;
  };

  return (
    <section
      aria-label="Signal Analyzer"
      className={`shrink-0 bg-white border-t border-slate-200 flex flex-col transition-[height] duration-200 ${
        expanded ? 'h-[430px]' : 'h-[296px]'
      }`}
    >
      {/* Analyzer Toolbar */}
      <div className="h-10 px-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
            {(
              [
                ['split', 'Multi-Domain'],
                ['spectrum', 'Spectrum (FFT)'],
                ['waveform', 'Waveform (Time)'],
                ['constellation', 'Constellation'],
              ] as [AnalyzerViewMode, string][]
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === mode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Probe Selectors */}
          <div className="flex items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-mono font-semibold text-blue-600">Trace A</span>
              <select
                value={probeAId ?? ''}
                onChange={(e) => onChangeProbeA(e.target.value)}
                className="px-2 py-1 text-xs bg-white border border-slate-200 rounded text-slate-800 max-w-[160px] focus:outline-none focus:border-blue-600"
              >
                {nodes.length === 0 && <option value="">No blocks</option>}
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label || BLOCK_MAP[n.type]?.name || n.type}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-mono font-semibold text-amber-600">Trace B</span>
              <select
                value={probeBId ?? ''}
                onChange={(e) => onChangeProbeB(e.target.value ? e.target.value : null)}
                className="px-2 py-1 text-xs bg-white border border-slate-200 rounded text-slate-800 max-w-[160px] focus:outline-none focus:border-amber-600"
              >
                <option value="">Off</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label || BLOCK_MAP[n.type]?.name || n.type}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-3 shrink-0">
          {(viewMode === 'split' || viewMode === 'spectrum') && (
            <label className="flex items-center gap-1.5 text-xs text-slate-600 whitespace-nowrap">
              <span>Floor</span>
              <select
                value={dbFloor}
                onChange={(e) => setDbFloor(Number(e.target.value))}
                className="px-1.5 py-0.5 text-xs font-mono bg-white border border-slate-200 rounded text-slate-800"
              >
                <option value={-120}>-120 dB</option>
                <option value={-110}>-110 dB</option>
                <option value={-90}>-90 dB</option>
                <option value={-70}>-70 dB</option>
              </select>
            </label>
          )}

          {(viewMode === 'split' || viewMode === 'waveform') && (
            <div className="flex items-center gap-1.5 text-xs text-slate-600 whitespace-nowrap">
              <select
                value={waveChannel}
                onChange={(e) => setWaveChannel(e.target.value as 'iq' | 'i' | 'env')}
                aria-label="Waveform channel mode"
                className="px-1.5 py-0.5 text-xs bg-white border border-slate-200 rounded text-slate-800"
              >
                <option value="iq">I &amp; Q</option>
                <option value="i">Real (I)</option>
                <option value="env">Envelope</option>
              </select>
              <div className="flex items-center bg-white border border-slate-200 rounded divide-x divide-slate-200">
                <button
                  type="button"
                  onClick={() => handleZoomWave(1 / 1.5, 0.5)}
                  disabled={currentWaveZoom <= 1.01}
                  title="Zoom out waveform"
                  aria-label="Zoom out waveform"
                  className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-35 transition-colors"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 py-0.5 text-[11px] font-mono tabular-nums text-slate-700 min-w-[48px] text-center">
                  {currentWaveZoom >= 10 ? `${Math.round(currentWaveZoom)}×` : `${currentWaveZoom.toFixed(1)}×`}
                </span>
                <button
                  type="button"
                  onClick={() => handleZoomWave(1.5, 0.5)}
                  disabled={waveRange.end - waveRange.start <= minWaveSpan * 1.05}
                  title="Zoom in waveform"
                  aria-label="Zoom in waveform"
                  className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-35 transition-colors"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleResetWaveZoom}
                  disabled={currentWaveZoom <= 1.01}
                  title="Reset waveform zoom to full signal (1×)"
                  aria-label="Reset waveform zoom"
                  className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-35 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            title={expanded ? 'Restore analyzer height' : 'Expand analyzer height'}
            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded transition-colors"
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Analyzer Content Panels */}
      <div className="flex-1 min-h-0 flex divide-x divide-slate-200">
        {(viewMode === 'split' || viewMode === 'spectrum') && (
          <div className={`${viewMode === 'split' ? 'flex-[1.35]' : 'flex-1'} min-w-0 flex flex-col`}>
            <SpectrumPanel
              resA={resA}
              resB={resB}
              nameA={getNodeName(probeAId)}
              nameB={getNodeName(probeBId)}
              dbFloor={dbFloor}
            />
          </div>
        )}

        {(viewMode === 'split' || viewMode === 'waveform') && (
          <div className={`${viewMode === 'split' ? 'flex-1' : 'flex-1'} min-w-0 flex flex-col`}>
            <WaveformPanel
              resA={resA}
              resB={resB}
              waveRange={waveRange}
              waveChannel={waveChannel}
              minWaveSpan={minWaveSpan}
              onZoomWave={handleZoomWave}
              onPanWave={handlePanWave}
              onResetZoom={handleResetWaveZoom}
            />
          </div>
        )}

        {(viewMode === 'split' || viewMode === 'constellation') && (
          <div className={`${viewMode === 'split' ? 'w-[280px] shrink-0' : 'flex-1'} min-w-0 flex flex-col`}>
            <ConstellationPanel resA={resA} />
          </div>
        )}
      </div>
    </section>
  );
};

/* ---------------- SPECTRUM ANALYZER PANEL ---------------- */

const SpectrumPanel: React.FC<{
  resA?: NodeSimResult;
  resB?: NodeSimResult;
  nameA: string;
  nameB: string;
  dbFloor: number;
}> = ({ resA, resB, nameA, nameB, dbFloor }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const W = 680;
  const H = 200;
  const padL = 44;
  const padR = 14;
  const padT = 12;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const specA = resA?.spectrum;
  const specB = resB?.spectrum;

  const dbMax = useMemo(() => {
    let maxVal = 0;
    if (specA) maxVal = Math.max(maxVal, Math.ceil(specA.peakDb / 10) * 10 + 5);
    if (specB) maxVal = Math.max(maxVal, Math.ceil(specB.peakDb / 10) * 10 + 5);
    return Math.min(20, Math.max(5, maxVal));
  }, [specA, specB]);

  const toPath = (freqs: number[], mags: number[], minF: number, maxF: number) => {
    if (freqs.length === 0) return { line: '', area: '' };
    const spanF = Math.max(1, maxF - minF);
    const spanDb = Math.max(10, dbMax - dbFloor);

    // Downsample visually to max ~512 points while preserving local peaks
    const targetPts = 512;
    const step = Math.max(1, Math.floor(freqs.length / targetPts));
    const pts: { x: number; y: number }[] = [];

    for (let i = 0; i < freqs.length; i += step) {
      let bestIdx = i;
      if (step > 1) {
        let bestDb = -Infinity;
        for (let j = i; j < Math.min(freqs.length, i + step); j++) {
          if (mags[j] > bestDb) {
            bestDb = mags[j];
            bestIdx = j;
          }
        }
      }
      const x = padL + ((freqs[bestIdx] - minF) / spanF) * plotW;
      const clampedDb = Math.max(dbFloor, Math.min(dbMax, mags[bestIdx]));
      const y = padT + (1 - (clampedDb - dbFloor) / spanDb) * plotH;
      pts.push({ x, y });
    }

    const line = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const area =
      pts.length > 1
        ? `${line} L${pts[pts.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`
        : '';
    return { line, area };
  };

  if (!specA) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
        Run simulation or select Trace A to inspect frequency spectrum.
      </div>
    );
  }

  const minF = specA.freqs[0] ?? 0;
  const maxF = specA.freqs[specA.freqs.length - 1] ?? 24000;
  const spanF = Math.max(1, maxF - minF);
  const spanDb = Math.max(10, dbMax - dbFloor);

  const pathA = toPath(specA.freqs, specA.magsDb, minF, maxF);
  const pathB = specB ? toPath(specB.freqs, specB.magsDb, minF, maxF) : null;

  const peakX = padL + ((specA.peakFreq - minF) / spanF) * plotW;
  const peakY = padT + (1 - (Math.max(dbFloor, Math.min(dbMax, specA.peakDb)) - dbFloor) / spanDb) * plotH;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || specA.freqs.length === 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const norm = Math.max(0, Math.min(1, (relX - padL) / plotW));
    const idx = Math.round(norm * (specA.freqs.length - 1));
    setHoverIdx(idx);
  };

  const midTick = Math.round((dbMax + dbFloor) / 2);
  const q1Tick = Math.round((dbMax + midTick) / 2);
  const q3Tick = Math.round((midTick + dbFloor) / 2);
  const allYTicks = [dbMax, q1Tick, midTick, q3Tick, dbFloor];

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minF + t * spanF);

  const hoverFreq = hoverIdx !== null ? specA.freqs[hoverIdx] : null;
  const hoverDbA = hoverIdx !== null ? specA.magsDb[hoverIdx] : null;
  const hoverDbB = hoverIdx !== null && specB ? specB.magsDb[Math.min(hoverIdx, specB.magsDb.length - 1)] : null;
  const hoverX = hoverIdx !== null && hoverFreq !== null ? padL + ((hoverFreq - minF) / spanF) * plotW : null;

  return (
    <div className="flex-1 flex flex-col min-h-0 p-2.5">
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-xs font-semibold text-slate-900 whitespace-nowrap">
            Spectrum (Frequency Domain)
          </h3>
          <span className="text-[11px] font-mono text-slate-400 truncate">
            {nameA}
            {specB ? ` vs ${nameB}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-600 shrink-0">
          <span>
            Peak <strong className="text-slate-900">{formatFreqDetailed(specA.peakFreq)}</strong> ({specA.peakDb.toFixed(1)} dB)
          </span>
          <span className="hidden xl:inline">
            OBW <strong className="text-slate-900">{formatFreqDetailed(specA.obw99Hz)}</strong>
          </span>
        </div>
      </div>

      <div className="relative flex-1 min-h-0">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          className="w-full h-full cursor-crosshair block"
        >
          {/* Grid lines Y */}
          {allYTicks.map((val) => {
            const y = padT + (1 - (val - dbFloor) / spanDb) * plotH;
            return (
              <g key={val}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#E2E8F0" strokeWidth={1} />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[9px] font-mono"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* Grid lines X */}
          {xTicks.map((freq, idx) => {
            const x = padL + ((freq - minF) / spanF) * plotW;
            return (
              <g key={idx}>
                <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke="#F1F5F9" strokeWidth={1} />
                <text
                  x={x}
                  y={H - 6}
                  textAnchor={idx === 0 ? 'start' : idx === xTicks.length - 1 ? 'end' : 'middle'}
                  className="fill-slate-400 text-[9px] font-mono"
                >
                  {formatFreqLabel(freq)}
                </text>
              </g>
            );
          })}

          {/* DC Center line if two-sided */}
          {minF < 0 && maxF > 0 && (
            <line
              x1={padL + ((0 - minF) / spanF) * plotW}
              y1={padT}
              x2={padL + ((0 - minF) / spanF) * plotW}
              y2={padT + plotH}
              stroke="#CBD5E1"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          )}

          {/* Trace B (Reference) */}
          {pathB && (
            <path
              d={pathB.line}
              fill="none"
              stroke="#D97706"
              strokeWidth={1.5}
              strokeLinejoin="round"
              opacity={0.85}
            />
          )}

          {/* Trace A (Primary) */}
          <path d={pathA.area} fill="rgba(37, 99, 235, 0.08)" />
          <path
            d={pathA.line}
            fill="none"
            stroke="#2563EB"
            strokeWidth={1.75}
            strokeLinejoin="round"
          />

          {/* Peak Pin */}
          <circle cx={peakX} cy={peakY} r={3} fill="#2563EB" stroke="#FFFFFF" strokeWidth={1} />

          {/* Crosshair */}
          {hoverX !== null && hoverDbA !== null && (
            <g className="pointer-events-none">
              <line
                x1={hoverX}
                y1={padT}
                x2={hoverX}
                y2={padT + plotH}
                stroke="#64748B"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <circle
                cx={hoverX}
                cy={padT + (1 - (Math.max(dbFloor, Math.min(dbMax, hoverDbA)) - dbFloor) / spanDb) * plotH}
                r={3.5}
                fill="#2563EB"
              />
            </g>
          )}
        </svg>

        {/* Crosshair HUD */}
        {hoverFreq !== null && hoverDbA !== null && (
          <div className="absolute top-2 right-4 bg-white/95 border border-slate-200 rounded px-2 py-1 text-[11px] font-mono tabular-nums text-slate-700 pointer-events-none">
            <span>{formatFreqDetailed(hoverFreq)}</span>
            <span className="mx-1.5 text-slate-300">·</span>
            <span className="text-blue-600 font-semibold">A {hoverDbA.toFixed(1)} dB</span>
            {hoverDbB !== null && (
              <>
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="text-amber-600 font-semibold">B {hoverDbB.toFixed(1)} dB</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- WAVEFORM OSCILLOSCOPE PANEL ---------------- */

const WaveformPanel: React.FC<{
  resA?: NodeSimResult;
  resB?: NodeSimResult;
  waveRange: { start: number; end: number };
  waveChannel: 'iq' | 'i' | 'env';
  minWaveSpan: number;
  onZoomWave: (factor: number, anchorNorm?: number) => void;
  onPanWave: (newStart: number) => void;
  onResetZoom: () => void;
}> = ({ resA, resB, waveRange, waveChannel, minWaveSpan, onZoomWave, onPanWave, onResetZoom }) => {
  const plotWrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverSample, setHoverSample] = useState<number | null>(null);
  const [dragPan, setDragPan] = useState<{
    startClientX: number;
    origStart: number;
    plotPixelWidth: number;
  } | null>(null);

  const W = 520;
  const H = 200;
  const padL = 38;
  const padR = 12;
  const padT = 12;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const span = waveRange.end - waveRange.start;
  const isZoomed = span < 0.999;

  // Wheel zoom directly over waveform plot without scrolling page
  useEffect(() => {
    const el = plotWrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * W;
      const anchorNorm = Math.max(0, Math.min(1, (relX - padL) / plotW));
      const factor = e.deltaY < 0 ? 1.3 : 1 / 1.3;
      onZoomWave(factor, anchorNorm);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onZoomWave, plotW]);

  // Drag-to-pan across time axis when zoomed in
  useEffect(() => {
    if (!dragPan) return;
    const onMove = (e: MouseEvent) => {
      const dxPixels = e.clientX - dragPan.startClientX;
      const deltaNorm = -(dxPixels / Math.max(1, dragPan.plotPixelWidth)) * span;
      onPanWave(dragPan.origStart + deltaNorm);
    };
    const onUp = () => setDragPan(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragPan, span, onPanWave]);

  if (!resA) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
        Select Trace A to inspect time-domain waveform.
      </div>
    );
  }

  const bufA = resA.buffer;
  const fs = bufA.sampleRate;
  const totalLen = bufA.i.length;
  const startIdx = Math.max(0, Math.min(totalLen - 32, Math.floor(waveRange.start * totalLen)));
  const endIdx = Math.min(totalLen, Math.max(startIdx + 32, Math.ceil(waveRange.end * totalLen)));
  const viewLen = Math.max(32, endIdx - startIdx);

  let maxAmp = 0.05;
  for (let k = startIdx; k < endIdx && k < totalLen; k++) {
    maxAmp = Math.max(maxAmp, Math.abs(bufA.i[k]), Math.abs(bufA.q[k]));
    if (resB && k < resB.buffer.i.length) {
      maxAmp = Math.max(maxAmp, Math.abs(resB.buffer.i[k]));
    }
  }
  maxAmp *= 1.15;

  const buildTrace = (arrI: Float64Array, arrQ: Float64Array | null, mode: 'i' | 'q' | 'env') => {
    const pts: string[] = [];
    const target = 420;
    const step = Math.max(1, Math.floor(viewLen / target));
    for (let offset = 0; offset < viewLen; offset += step) {
      const idx = startIdx + offset;
      if (idx >= arrI.length) break;
      let v = arrI[idx];
      if (mode === 'q' && arrQ) v = arrQ[idx];
      if (mode === 'env' && arrQ) v = Math.hypot(arrI[idx], arrQ[idx]);
      const x = padL + (offset / Math.max(1, viewLen - 1)) * plotW;
      const y = padT + (0.5 - v / (2 * maxAmp)) * plotH;
      pts.push(`${pts.length === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const pathI = buildTrace(bufA.i, bufA.q, waveChannel === 'env' ? 'env' : 'i');
  const pathQ =
    waveChannel === 'iq' && bufA.isComplex ? buildTrace(bufA.i, bufA.q, 'q') : null;
  const pathB = resB ? buildTrace(resB.buffer.i, resB.buffer.q, 'i') : null;

  // Show discrete sample markers when zoomed in tightly
  const showSampleDots = viewLen <= 110;
  const sampleDots: { x: number; y: number }[] = [];
  if (showSampleDots) {
    for (let offset = 0; offset < viewLen; offset++) {
      const idx = startIdx + offset;
      if (idx >= bufA.i.length) break;
      const v =
        waveChannel === 'env'
          ? Math.hypot(bufA.i[idx], bufA.q[idx])
          : bufA.i[idx];
      sampleDots.push({
        x: padL + (offset / Math.max(1, viewLen - 1)) * plotW,
        y: padT + (0.5 - v / (2 * maxAmp)) * plotH,
      });
    }
  }

  const tStartMs = (startIdx / fs) * 1000;
  const tSpanMs = (viewLen / fs) * 1000;
  const zoomFactor = 1 / Math.max(0.001, span);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const norm = Math.max(0, Math.min(1, (relX - padL) / plotW));
    const idx = Math.min(totalLen - 1, startIdx + Math.round(norm * (viewLen - 1)));
    setHoverSample(idx);
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isZoomed) return;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    setDragPan({
      startClientX: e.clientX,
      origStart: waveRange.start,
      plotPixelWidth: rect.width * (plotW / W),
    });
  };

  const timePrecision = tSpanMs < 2 ? 2 : 1;

  return (
    <div className="flex-1 flex flex-col min-h-0 p-2.5">
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-xs font-semibold text-slate-900 whitespace-nowrap">
            Waveform (Time Domain)
          </h3>
          <span className="text-[11px] font-mono text-slate-400 truncate">
            {tSpanMs.toFixed(timePrecision)} ms · {viewLen} smp
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center bg-slate-50 border border-slate-200 rounded divide-x divide-slate-200">
            <button
              type="button"
              onClick={() => onZoomWave(1 / 1.5, 0.5)}
              disabled={!isZoomed}
              title="Zoom out waveform"
              aria-label="Zoom out waveform"
              className="p-1 text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-35 transition-colors"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <span className="px-1.5 text-[10px] font-mono tabular-nums text-slate-700">
              {zoomFactor >= 10 ? `${Math.round(zoomFactor)}×` : `${zoomFactor.toFixed(1)}×`}
            </span>
            <button
              type="button"
              onClick={() => onZoomWave(1.5, 0.5)}
              disabled={span <= minWaveSpan * 1.05}
              title="Zoom in waveform"
              aria-label="Zoom in waveform"
              className="p-1 text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-35 transition-colors"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
            {isZoomed && (
              <button
                type="button"
                onClick={onResetZoom}
                title="Reset to full waveform (1×)"
                aria-label="Reset waveform zoom"
                className="px-1.5 py-0.5 text-[10px] font-mono text-slate-600 hover:text-slate-900 hover:bg-white transition-colors"
              >
                1×
              </button>
            )}
          </div>

          <span className="hidden xl:inline text-[11px] font-mono tabular-nums text-slate-600 whitespace-nowrap">
            RMS <strong className="text-slate-900">{resA.metrics.rms.toFixed(3)}V</strong>
          </span>
        </div>
      </div>

      <div ref={plotWrapRef} className="relative flex-1 min-h-0">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          onMouseMove={handleMouseMove}
          onMouseDown={handleMouseDown}
          onMouseLeave={() => setHoverSample(null)}
          className={`w-full h-full block ${
            dragPan ? 'cursor-grabbing' : isZoomed ? 'cursor-grab' : 'cursor-crosshair'
          }`}
        >
          {/* Zero and +/- lines */}
          {[maxAmp, 0, -maxAmp].map((val, idx) => {
            const y = padT + (0.5 - val / (2 * maxAmp)) * plotH;
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke={val === 0 ? '#CBD5E1' : '#E2E8F0'}
                  strokeWidth={1}
                />
                <text x={padL - 5} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                  {val === 0 ? '0' : val.toFixed(1)}
                </text>
              </g>
            );
          })}

          {[0, 0.5, 1].map((frac, idx) => {
            const x = padL + frac * plotW;
            const ms = tStartMs + frac * tSpanMs;
            return (
              <g key={idx}>
                <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke="#F1F5F9" strokeWidth={1} />
                <text
                  x={x}
                  y={H - 6}
                  textAnchor={idx === 0 ? 'start' : idx === 2 ? 'end' : 'middle'}
                  className="fill-slate-400 text-[9px] font-mono"
                >
                  {ms.toFixed(timePrecision)} ms
                </text>
              </g>
            );
          })}

          {pathB && (
            <path d={pathB} fill="none" stroke="#D97706" strokeWidth={1.25} opacity={0.7} />
          )}
          {pathQ && (
            <path d={pathQ} fill="none" stroke="#0891B2" strokeWidth={1.3} opacity={0.85} />
          )}
          <path d={pathI} fill="none" stroke="#2563EB" strokeWidth={1.6} />

          {sampleDots.map((pt, idx) => (
            <circle key={idx} cx={pt.x} cy={pt.y} r={2} fill="#2563EB" />
          ))}

          {hoverSample !== null && hoverSample >= startIdx && hoverSample < endIdx && (
            <line
              x1={padL + ((hoverSample - startIdx) / Math.max(1, viewLen - 1)) * plotW}
              y1={padT}
              x2={padL + ((hoverSample - startIdx) / Math.max(1, viewLen - 1)) * plotW}
              y2={padT + plotH}
              stroke="#64748B"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          )}
        </svg>

        {hoverSample !== null && (
          <div className="absolute top-2 right-3 bg-white/95 border border-slate-200 rounded px-2 py-1 text-[11px] font-mono tabular-nums text-slate-700 pointer-events-none">
            {((hoverSample / fs) * 1000).toFixed(3)} ms · I {bufA.i[hoverSample].toFixed(3)}
            {bufA.isComplex ? ` · Q ${bufA.q[hoverSample].toFixed(3)}` : ''}
          </div>
        )}
      </div>

      {/* Interactive Time Scrubber when zoomed in */}
      {isZoomed && (
        <div className="mt-1 flex items-center gap-2 shrink-0">
          <input
            type="range"
            min={0}
            max={Math.max(0.001, 1 - span)}
            step={0.002}
            value={waveRange.start}
            onChange={(e) => onPanWave(parseFloat(e.target.value))}
            aria-label="Pan waveform time window"
            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
          />
        </div>
      )}
    </div>
  );
};

/* ---------------- CONSTELLATION & EVM PANEL ---------------- */

const ConstellationPanel: React.FC<{ resA?: NodeSimResult }> = ({ resA }) => {
  const c = resA?.constellation;
  const hasMod = Boolean(resA?.buffer.modOrder);

  return (
    <div className="flex-1 flex flex-col min-h-0 p-2.5">
      <div className="flex items-center justify-between gap-2 mb-1">
        <h3 className="text-xs font-semibold text-slate-900 whitespace-nowrap">
          Constellation / EVM
        </h3>
        {c && c.points.length > 0 && (
          <span className="text-[11px] font-mono tabular-nums text-slate-600">
            {hasMod
              ? `${c.modOrder === 2 ? 'BPSK' : c.modOrder === 4 ? 'QPSK' : `${c.modOrder}-QAM`} · EVM ${c.evmPercent.toFixed(1)}%`
              : 'I/Q Phase'}
          </span>
        )}
      </div>

      {!resA || !c || c.points.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-400 text-center px-4">
          Connect a QAM or OFDM chain to view constellation scatter &amp; EVM.
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex items-center justify-center gap-3">
          <svg viewBox="-1.55 -1.55 3.1 3.1" className="h-full max-h-[180px] aspect-square border border-slate-200 rounded bg-slate-50/40">
            {/* Axes */}
            <line x1={-1.55} y1={0} x2={1.55} y2={0} stroke="#CBD5E1" strokeWidth={0.02} />
            <line x1={0} y1={-1.55} x2={0} y2={1.55} stroke="#CBD5E1" strokeWidth={0.02} />
            <circle cx={0} cy={0} r={1} fill="none" stroke="#E2E8F0" strokeWidth={0.015} strokeDasharray="0.06 0.06" />

            {/* Ideal Grid Targets */}
            {hasMod &&
              c.idealGrid.map((g, idx) => (
                <g key={idx} transform={`translate(${g.i}, ${-g.q})`}>
                  <line x1={-0.06} y1={0} x2={0.06} y2={0} stroke="#94A3B8" strokeWidth={0.02} />
                  <line x1={0} y1={-0.06} x2={0} y2={0.06} stroke="#94A3B8" strokeWidth={0.02} />
                </g>
              ))}

            {/* Measured Symbol Points */}
            {c.points.map((pt, idx) => (
              <circle
                key={idx}
                cx={Math.max(-1.5, Math.min(1.5, pt.i))}
                cy={Math.max(-1.5, Math.min(1.5, -pt.q))}
                r={0.032}
                fill="#2563EB"
                opacity={0.72}
              />
            ))}
          </svg>

          {hasMod && (
            <div className="hidden sm:flex flex-col gap-2 text-xs font-mono tabular-nums">
              <div>
                <div className="text-[10px] uppercase text-slate-400">RMS EVM</div>
                <div className="text-sm font-semibold text-slate-900">
                  {c.evmPercent.toFixed(2)}%
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">MER</div>
                <div className="text-sm font-semibold text-slate-900">
                  {c.merDb.toFixed(1)} dB
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Symbols</div>
                <div className="text-xs text-slate-700">{c.points.length}</div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
