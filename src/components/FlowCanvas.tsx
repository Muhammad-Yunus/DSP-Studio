import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus, Trash2, X } from 'lucide-react';
import { BLOCK_MAP, CATEGORY_META } from '../dsp/blocks';
import { FlowEdge, FlowNode, SimulationResult } from '../dsp/types';
import { getBlockIcon } from './BlockCatalog';

export const NODE_WIDTH = 216;
export const NODE_HEIGHT = 104;

interface FlowCanvasProps {
  nodes: FlowNode[];
  edges: FlowEdge[];
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  probeAId: string | null;
  probeBId: string | null;
  simResult: SimulationResult | null;
  isSimActive: boolean;
  onSelectNode: (id: string | null) => void;
  onSelectEdge: (id: string | null) => void;
  onMoveNode: (id: string, x: number, y: number) => void;
  onDropNewBlock: (type: string, x: number, y: number) => void;
  onConnect: (fromNodeId: string, fromPortId: string, toNodeId: string, toPortId: string) => void;
  onDeleteNode: (id: string) => void;
  onDeleteEdge: (id: string) => void;
  onSetProbeA: (id: string) => void;
  onSetProbeB: (id: string | null) => void;
}

function getPortPosition(node: FlowNode, portId: string, kind: 'input' | 'output'): { x: number; y: number } {
  const def = BLOCK_MAP[node.type];
  if (!def) {
    return { x: kind === 'input' ? node.x : node.x + NODE_WIDTH, y: node.y + 56 };
  }
  const list = kind === 'input' ? def.inputs : def.outputs;
  const idx = Math.max(0, list.findIndex((p) => p.id === portId));
  const count = Math.max(1, list.length);

  // Body center around y + 58
  let y = node.y + 58;
  if (count === 2) {
    y = idx === 0 ? node.y + 44 : node.y + 72;
  }
  return {
    x: kind === 'input' ? node.x : node.x + NODE_WIDTH,
    y,
  };
}

function formatFreqShort(hz: number): string {
  const abs = Math.abs(hz);
  if (abs >= 1000) return `${(hz / 1000).toFixed(1)} kHz`;
  return `${Math.round(hz)} Hz`;
}

function formatParamSummary(node: FlowNode): string {
  const p = node.params;
  switch (node.type) {
    case 'sine_osc':
      return `${formatFreqShort(Number(p.freq ?? 0))} · ${Number(p.amp ?? 1).toFixed(1)}V · ${p.complex === 'complex' ? 'I/Q' : 'Real'}`;
    case 'multi_tone':
      return `${formatFreqShort(Number(p.f1 ?? 0))} + ${formatFreqShort(Number(p.f2 ?? 0))} + ${formatFreqShort(Number(p.f3 ?? 0))}`;
    case 'chirp_gen':
      return `${formatFreqShort(Number(p.fStart ?? 0))} → ${formatFreqShort(Number(p.fStop ?? 0))}`;
    case 'square_gen':
      return `${formatFreqShort(Number(p.freq ?? 0))} · ${p.duty ?? 50}% duty`;
    case 'noise_gen':
      return `RMS ${Number(p.rms ?? 0.2).toFixed(2)}V · ${p.complex === 'complex' ? 'I/Q' : 'Real'}`;
    case 'qam_tx': {
      const m = Number(p.modOrder ?? 16);
      const label = m === 2 ? 'BPSK' : m === 4 ? 'QPSK' : `${m}-QAM`;
      return `${label} · ${p.sps ?? 6} sps · α ${p.rolloff ?? 0.35}`;
    }
    case 'ofdm_tx':
      return `${p.fftN ?? 128}-pt · ${p.modOrder ?? 16}-QAM · CP ${p.cpLen ?? 16}`;
    case 'fir_lowpass':
    case 'fir_highpass':
      return `fc ${formatFreqShort(Number(p.cutoff ?? 3500))} · ${p.taps ?? 63} taps`;
    case 'fir_bandpass':
      return `${formatFreqShort(Number(p.fLow ?? 5000))}–${formatFreqShort(Number(p.fHigh ?? 11000))}`;
    case 'fir_notch':
      return `f0 ${formatFreqShort(Number(p.fCenter ?? 5500))} · BW ${formatFreqShort(Number(p.bandwidth ?? 1600))}`;
    case 'rrc_filter':
      return `${p.sps ?? 6} sps · α ${p.rolloff ?? 0.35}`;
    case 'moving_avg':
      return `${p.length ?? 8}-sample window`;
    case 'mixer_nco':
      return `LO ${formatFreqShort(Number(p.loFreq ?? 8000))} · ${p.mode === 'complex' ? 'SSB' : 'DSB'}`;
    case 'awgn_channel':
      return `SNR ${Number(p.snrDb ?? 22).toFixed(1)} dB`;
    case 'pa_nonlinear':
      return `Drive +${Number(p.driveDb ?? 7.5).toFixed(1)} dB · Vsat ${p.satLevel ?? 1}V`;
    case 'phase_noise_cfo':
      return `CFO ${p.cfoHz ?? 0} Hz · Jitter ${p.jitterDeg ?? 2.5}°`;
    case 'multipath_channel':
      return `Delay ${p.delaySamples ?? 6} smp · Gain ${p.echoGain ?? 0.65}`;
    case 'gain_block':
      return `${Number(p.gainDb ?? 0) >= 0 ? '+' : ''}${Number(p.gainDb ?? 0).toFixed(1)} dB${p.invert ? ' · Inv' : ''}`;
    case 'adder_2':
      return `wA ${p.weightA ?? 1} · wB ${p.weightB ?? 1}`;
    case 'multiplier_2':
      return `Scale ×${p.scale ?? 1}`;
    case 'delay_block':
      return `${p.samples ?? 4} samples`;
    case 'spectrum_sink':
      return 'FFT Frequency Sink';
    case 'scope_sink':
      return 'Time Waveform Sink';
    case 'constellation_sink':
      return 'I/Q Constellation & EVM';
    default:
      return '';
  }
}

export const FlowCanvas: React.FC<FlowCanvasProps> = ({
  nodes,
  edges,
  selectedNodeId,
  selectedEdgeId,
  probeAId,
  probeBId,
  simResult,
  isSimActive,
  onSelectNode,
  onSelectEdge,
  onMoveNode,
  onDropNewBlock,
  onConnect,
  onDeleteNode,
  onDeleteEdge,
  onSetProbeA,
  onSetProbeB,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState({ x: 24, y: 24 });
  const [zoom, setZoom] = useState(1);

  const [draggingNode, setDraggingNode] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [panning, setPanning] = useState<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const [wiring, setWiring] = useState<{
    fromNodeId: string;
    fromPortId: string;
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const [hoveredInputPort, setHoveredInputPort] = useState<{
    nodeId: string;
    portId: string;
  } | null>(null);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  const handleFitView = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || nodes.length === 0) {
      setPan({ x: 24, y: 24 });
      setZoom(1);
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + NODE_WIDTH);
      maxY = Math.max(maxY, n.y + NODE_HEIGHT);
    }
    const contentW = Math.max(200, maxX - minX);
    const contentH = Math.max(120, maxY - minY);
    const pad = 48;
    const scaleX = (rect.width - pad * 2) / contentW;
    const scaleY = (rect.height - pad * 2) / contentH;
    const nextZoom = Math.max(0.55, Math.min(1.15, Math.min(scaleX, scaleY)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setZoom(nextZoom);
    setPan({
      x: rect.width / 2 - cx * nextZoom,
      y: rect.height / 2 - cy * nextZoom,
    });
  }, [nodes]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.key === 'Escape') {
        setWiring(null);
        onSelectEdge(null);
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedEdgeId) {
          e.preventDefault();
          onDeleteEdge(selectedEdgeId);
        } else if (selectedNodeId) {
          e.preventDefault();
          onDeleteNode(selectedNodeId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedEdgeId, selectedNodeId, onDeleteEdge, onDeleteNode, onSelectEdge]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (draggingNode) {
        const dx = (e.clientX - draggingNode.startClientX) / zoom;
        const dy = (e.clientY - draggingNode.startClientY) / zoom;
        const snap = (v: number) => Math.round(v / 10) * 10;
        onMoveNode(draggingNode.id, snap(draggingNode.origX + dx), snap(draggingNode.origY + dy));
      } else if (panning) {
        setPan({
          x: panning.origPanX + (e.clientX - panning.startClientX),
          y: panning.origPanY + (e.clientY - panning.startClientY),
        });
      } else if (wiring) {
        const w = screenToWorld(e.clientX, e.clientY);
        setWiring((prev) => (prev ? { ...prev, currX: w.x, currY: w.y } : null));
      }
    };

    const onMouseUp = () => {
      if (draggingNode) setDraggingNode(null);
      if (panning) setPanning(null);
      if (wiring && hoveredInputPort) {
        if (hoveredInputPort.nodeId !== wiring.fromNodeId) {
          onConnect(wiring.fromNodeId, wiring.fromPortId, hoveredInputPort.nodeId, hoveredInputPort.portId);
        }
        setWiring(null);
      } else if (wiring) {
        // Keep wiring active only if user clicked without dragging far, otherwise cancel
        const dist = Math.hypot(wiring.currX - wiring.startX, wiring.currY - wiring.startY);
        if (dist > 14) {
          setWiring(null);
        }
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [draggingNode, panning, wiring, hoveredInputPort, zoom, onMoveNode, onConnect, screenToWorld]);

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
    }
    const factor = e.deltaY < 0 ? 1.07 : 0.93;
    setZoom((z) => Math.max(0.45, Math.min(1.6, Number((z * factor).toFixed(2)))));
  };

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (e.target !== containerRef.current && !(e.target as HTMLElement).dataset.canvasBg) return;
    onSelectNode(null);
    onSelectEdge(null);
    setWiring(null);
    setPanning({
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const blockType = e.dataTransfer.getData('application/dspsim-block');
    if (!blockType) return;
    const pt = screenToWorld(e.clientX, e.clientY);
    onDropNewBlock(blockType, Math.round((pt.x - NODE_WIDTH / 2) / 10) * 10, Math.round((pt.y - 40) / 10) * 10);
  };

  const nodeById = useMemo(() => {
    const map = new Map<string, FlowNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const makeBezier = (x1: number, y1: number, x2: number, y2: number) => {
    const dx = Math.max(48, Math.abs(x2 - x1) * 0.5);
    return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  };

  return (
    <div
      ref={containerRef}
      onMouseDown={handleCanvasMouseDown}
      onWheel={handleWheel}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={handleDrop}
      data-canvas-bg="true"
      className="relative flex-1 overflow-hidden dsp-grid-bg select-none cursor-grab active:cursor-grabbing"
    >
      {/* World Transform Layer */}
      <div
        data-canvas-bg="true"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
        className="absolute inset-0 pointer-events-none"
      >
        {/* SVG Edges Layer */}
        <svg className="overflow-visible absolute top-0 left-0 w-1 h-1 pointer-events-auto">
          {edges.map((edge) => {
            const fromNode = nodeById.get(edge.fromNodeId);
            const toNode = nodeById.get(edge.toNodeId);
            if (!fromNode || !toNode) return null;
            const p1 = getPortPosition(fromNode, edge.fromPortId, 'output');
            const p2 = getPortPosition(toNode, edge.toPortId, 'input');
            const pathD = makeBezier(p1.x, p1.y, p2.x, p2.y);
            const isSelected = selectedEdgeId === edge.id;
            const srcComplex = simResult?.nodeResults[fromNode.id]?.buffer.isComplex ?? false;
            const midX = (p1.x + p2.x) / 2;
            const midY = (p1.y + p2.y) / 2;

            return (
              <g key={edge.id} className="group cursor-pointer">
                {/* Invisible wide hit-area path */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectEdge(edge.id);
                    onSelectNode(null);
                  }}
                />
                {/* Base Signal Wire */}
                <path
                  d={pathD}
                  fill="none"
                  stroke={isSelected ? '#DC2626' : srcComplex ? '#0891B2' : '#475569'}
                  strokeWidth={isSelected ? 2.5 : 2}
                  strokeLinecap="round"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectEdge(edge.id);
                    onSelectNode(null);
                  }}
                />
                {/* Subtle animated flow overlay when simulation succeeded */}
                {isSimActive && !isSelected && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={srcComplex ? '#67E8F9' : '#94A3B8'}
                    strokeWidth={1.5}
                    className="animate-wire-flow pointer-events-none"
                  />
                )}
                {/* Disconnect button on selected wire */}
                {isSelected && (
                  <g
                    transform={`translate(${midX}, ${midY})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteEdge(edge.id);
                    }}
                    className="cursor-pointer"
                  >
                    <circle r={10} fill="#FFFFFF" stroke="#DC2626" strokeWidth={1.5} />
                    <path d="M -3.5 -3.5 L 3.5 3.5 M 3.5 -3.5 L -3.5 3.5" stroke="#DC2626" strokeWidth={1.5} />
                  </g>
                )}
              </g>
            );
          })}

          {/* Active Rubber-band Wire */}
          {wiring && (
            <path
              d={makeBezier(wiring.startX, wiring.startY, wiring.currX, wiring.currY)}
              fill="none"
              stroke="#2563EB"
              strokeWidth={2}
              strokeDasharray="5 4"
              className="pointer-events-none"
            />
          )}
        </svg>

        {/* Nodes Layer */}
        {nodes.map((node) => {
          const def = BLOCK_MAP[node.type];
          if (!def) return null;
          const catMeta = CATEGORY_META[def.category];
          const isSelected = selectedNodeId === node.id;
          const isProbeA = probeAId === node.id;
          const isProbeB = probeBId === node.id;
          const res = simResult?.nodeResults[node.id];

          const borderClass = isSelected
            ? 'border-blue-600 ring-2 ring-blue-600/20'
            : isProbeA
              ? 'border-blue-500'
              : isProbeB
                ? 'border-amber-500'
                : 'border-slate-300 hover:border-slate-400';

          return (
            <div
              key={node.id}
              style={{
                left: node.x,
                top: node.y,
                width: NODE_WIDTH,
                height: NODE_HEIGHT,
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
                onSelectNode(node.id);
                onSelectEdge(null);
                setDraggingNode({
                  id: node.id,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  origX: node.x,
                  origY: node.y,
                });
              }}
              className={`pointer-events-auto absolute bg-white border ${borderClass} rounded-lg flex flex-col justify-between transition-[border-color] duration-150 cursor-move`}
            >
              {/* Node Header */}
              <div className="px-2.5 py-1.5 border-b border-slate-100 bg-slate-50/80 rounded-t-lg flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className={catMeta.accentColor}>
                    {getBlockIcon(node.type, def.category)}
                  </span>
                  <span className="text-xs font-semibold text-slate-900 truncate">
                    {node.label || def.name}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Inspect as Trace A (Primary)"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSetProbeA(node.id);
                    }}
                    className={`w-5 h-5 rounded text-[10px] font-mono font-semibold flex items-center justify-center transition-colors ${
                      isProbeA
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-blue-600 hover:bg-blue-50'
                    }`}
                  >
                    A
                  </button>
                  <button
                    type="button"
                    title="Compare as Trace B (Reference)"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSetProbeB(isProbeB ? null : node.id);
                    }}
                    className={`w-5 h-5 rounded text-[10px] font-mono font-semibold flex items-center justify-center transition-colors ${
                      isProbeB
                        ? 'bg-amber-500 text-white'
                        : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'
                    }`}
                  >
                    B
                  </button>
                  <button
                    type="button"
                    title="Delete block"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteNode(node.id);
                    }}
                    className="w-5 h-5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Node Body */}
              <div className="px-3 py-1.5 flex-1 flex flex-col justify-center">
                <div className="text-[11px] font-mono tabular-nums text-slate-600 truncate">
                  {formatParamSummary(node)}
                </div>
                {res ? (
                  <div className="mt-1 text-[10px] font-mono tabular-nums text-slate-500 truncate">
                    {res.metrics.evmPercent !== undefined
                      ? `EVM ${res.metrics.evmPercent.toFixed(1)}% · MER ${res.metrics.merDb?.toFixed(1)} dB`
                      : `Peak ${formatFreqShort(res.metrics.peakFreqHz)} · ${res.metrics.peakDb.toFixed(1)} dB`}
                  </div>
                ) : (
                  <div className="mt-1 text-[10px] font-mono text-slate-400">
                    {catMeta.shortLabel}
                  </div>
                )}
              </div>

              {/* Input Ports */}
              {def.inputs.map((port) => {
                const pos = getPortPosition(node, port.id, 'input');
                const topRel = pos.y - node.y;
                const isHovered =
                  hoveredInputPort?.nodeId === node.id && hoveredInputPort?.portId === port.id;
                const isWiringTarget = Boolean(wiring && wiring.fromNodeId !== node.id);

                return (
                  <div
                    key={port.id}
                    style={{ top: topRel - 9, left: -9 }}
                    onMouseEnter={() => setHoveredInputPort({ nodeId: node.id, portId: port.id })}
                    onMouseLeave={() => setHoveredInputPort(null)}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      if (wiring && wiring.fromNodeId !== node.id) {
                        onConnect(wiring.fromNodeId, wiring.fromPortId, node.id, port.id);
                        setWiring(null);
                      }
                    }}
                    title={`Input: ${port.label}`}
                    className="absolute w-[18px] h-[18px] flex items-center justify-center cursor-crosshair group"
                  >
                    <span
                      className={`w-3 h-3 rounded-full border-2 transition-transform ${
                        isHovered && isWiringTarget
                          ? 'bg-blue-600 border-blue-600 scale-125'
                          : isWiringTarget
                            ? 'bg-blue-50 border-blue-600'
                            : 'bg-white border-slate-500 group-hover:border-blue-600'
                      }`}
                    />
                    {def.inputs.length > 1 && (
                      <span className="ml-4 text-[9px] font-mono font-medium text-slate-400 pointer-events-none">
                        {port.label}
                      </span>
                    )}
                  </div>
                );
              })}

              {/* Output Ports */}
              {def.outputs.map((port) => {
                const pos = getPortPosition(node, port.id, 'output');
                const topRel = pos.y - node.y;
                return (
                  <div
                    key={port.id}
                    style={{ top: topRel - 9, right: -9 }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setWiring({
                        fromNodeId: node.id,
                        fromPortId: port.id,
                        startX: pos.x,
                        startY: pos.y,
                        currX: pos.x,
                        currY: pos.y,
                      });
                    }}
                    title={`Drag from ${port.label} to an input port`}
                    className="absolute w-[18px] h-[18px] flex items-center justify-center cursor-crosshair group"
                  >
                    <span className="w-3 h-3 rounded-full bg-white border-2 border-blue-600 group-hover:bg-blue-600 transition-colors" />
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Empty Canvas State */}
      {nodes.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="bg-white/95 border border-slate-200 rounded-lg px-6 py-5 text-center max-w-sm pointer-events-auto">
            <h3 className="text-sm font-semibold text-slate-900">Empty Signal Canvas</h3>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Drag DSP blocks from the catalog on the left, or load an engineering preset from the top bar to begin simulating.
            </p>
          </div>
        </div>
      )}

      {/* Wiring Hint Banner */}
      {wiring && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-xs px-3 py-1.5 rounded-md pointer-events-none">
          Drop onto a block input port to connect · Press Esc to cancel
        </div>
      )}

      {/* Selected Wire Quick Action */}
      {selectedEdgeId && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-white border border-slate-200 rounded-md px-3 py-1.5 flex items-center gap-3 text-xs">
          <span className="text-slate-700 font-medium">Wire selected</span>
          <button
            type="button"
            onClick={() => onDeleteEdge(selectedEdgeId)}
            className="text-rose-600 hover:text-rose-700 font-medium inline-flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Disconnect
          </button>
        </div>
      )}

      {/* Zoom & View HUD */}
      <div className="absolute bottom-3 right-3 bg-white border border-slate-200 rounded-md flex items-center divide-x divide-slate-200 text-xs">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
          aria-label="Zoom out"
          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="px-2.5 py-1 font-mono tabular-nums text-[11px] text-slate-600">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))))}
          aria-label="Zoom in"
          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleFitView}
          title="Fit signal graph to viewport"
          className="px-2 py-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors inline-flex items-center gap-1 whitespace-nowrap"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span className="text-[11px] font-medium">Fit</span>
        </button>
      </div>
    </div>
  );
};
