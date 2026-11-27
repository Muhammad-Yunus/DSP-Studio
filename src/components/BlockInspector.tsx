import React from 'react';
import { Trash2 } from 'lucide-react';
import { BLOCK_MAP, CATEGORY_META } from '../dsp/blocks';
import { FlowNode, SimulationResult } from '../dsp/types';

interface BlockInspectorProps {
  selectedNode: FlowNode | null;
  nodes: FlowNode[];
  probeAId: string | null;
  probeBId: string | null;
  simResult: SimulationResult | null;
  onUpdateParam: (nodeId: string, key: string, value: number | string | boolean) => void;
  onUpdateLabel: (nodeId: string, label: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onSelectNode: (nodeId: string) => void;
  onSetProbeA: (nodeId: string) => void;
  onSetProbeB: (nodeId: string | null) => void;
}

function formatFreq(hz: number): string {
  const abs = Math.abs(hz);
  if (abs >= 1000) return `${(hz / 1000).toFixed(2)} kHz`;
  return `${hz.toFixed(1)} Hz`;
}

export const BlockInspector: React.FC<BlockInspectorProps> = ({
  selectedNode,
  nodes,
  probeAId,
  probeBId,
  simResult,
  onUpdateParam,
  onUpdateLabel,
  onDeleteNode,
  onSelectNode,
  onSetProbeA,
  onSetProbeB,
}) => {
  if (!selectedNode) {
    const order = simResult?.executionOrder ?? [];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    return (
      <aside className="w-72 shrink-0 bg-slate-50 border-l border-slate-200 flex flex-col h-full">
        <div className="p-3.5 border-b border-slate-200 bg-white">
          <h2 className="text-xs font-semibold tracking-wider uppercase text-slate-500">
            Parameter Inspector
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Select any block on the canvas to tune its DSP parameters and inspect metrics.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Execution Topology
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {nodes.length} nodes
              </span>
            </div>

            {nodes.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 border border-dashed border-slate-200 rounded-md text-center bg-white">
                No blocks placed yet.
              </div>
            ) : (
              <div className="space-y-1">
                {(order.length > 0 ? order : nodes.map((n) => n.id)).map((id, idx) => {
                  const n = nodeMap.get(id);
                  if (!n) return null;
                  const def = BLOCK_MAP[n.type];
                  const isA = probeAId === n.id;
                  const isB = probeBId === n.id;

                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectNode(id)}
                      className="w-full text-left px-2.5 py-2 bg-white border border-slate-200 hover:border-blue-500 rounded-md transition-colors flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 truncate">
                          <span className="font-mono text-slate-400 mr-1.5">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          {n.label || def?.name || n.type}
                        </div>
                      </div>
                      <div className="text-[10px] font-mono shrink-0 text-slate-500">
                        {isA ? 'Probe A' : isB ? 'Probe B' : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Canvas Controls
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li>Drag output terminal to input terminal to wire blocks.</li>
              <li>Click any wire or press Delete to disconnect.</li>
              <li>Click A / B on any block header to compare spectra.</li>
            </ul>
          </div>
        </div>
      </aside>
    );
  }

  const def = BLOCK_MAP[selectedNode.type];
  const catMeta = def ? CATEGORY_META[def.category] : null;
  const nodeRes = simResult?.nodeResults[selectedNode.id];
  const isProbeA = probeAId === selectedNode.id;
  const isProbeB = probeBId === selectedNode.id;

  return (
    <aside className="w-72 shrink-0 bg-slate-50 border-l border-slate-200 flex flex-col h-full">
      <div className="p-3.5 border-b border-slate-200 bg-white">
        <div className="text-[11px] font-medium text-slate-500">
          {catMeta?.label ?? 'DSP Block'} · {selectedNode.type}
        </div>
        <input
          type="text"
          value={selectedNode.label ?? def?.name ?? selectedNode.type}
          onChange={(e) => onUpdateLabel(selectedNode.id, e.target.value)}
          aria-label="Block label"
          className="mt-1 w-full text-sm font-semibold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none py-0.5"
        />
        <p className="mt-1 text-xs text-slate-500 leading-snug">{def?.shortDesc}</p>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onSetProbeA(selectedNode.id)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              isProbeA
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-700 border-slate-200 hover:border-blue-500'
            }`}
          >
            {isProbeA ? 'Active Trace A' : 'Set Trace A'}
          </button>
          <button
            type="button"
            onClick={() => onSetProbeB(isProbeB ? null : selectedNode.id)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              isProbeB
                ? 'bg-amber-500 text-white border-amber-500'
                : 'bg-white text-slate-700 border-slate-200 hover:border-amber-500'
            }`}
          >
            {isProbeB ? 'Active Trace B' : 'Set Trace B'}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* Parameters Section */}
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
            Parameters
          </h3>
          {!def || def.params.length === 0 ? (
            <div className="text-xs text-slate-500 bg-white border border-slate-200 rounded-md p-3">
              This block acts as a signal probe sink with no configurable parameters.
            </div>
          ) : (
            <div className="space-y-3.5">
              {def.params.map((param) => {
                const val = selectedNode.params[param.key] ?? param.defaultValue;

                if (param.type === 'select') {
                  return (
                    <div key={param.key} className="space-y-1">
                      <label className="block text-xs font-medium text-slate-700">
                        {param.label}
                      </label>
                      <select
                        value={String(val)}
                        onChange={(e) => onUpdateParam(selectedNode.id, param.key, e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
                      >
                        {param.options?.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                if (param.type === 'boolean') {
                  return (
                    <label
                      key={param.key}
                      className="flex items-center justify-between py-1 cursor-pointer"
                    >
                      <span className="text-xs font-medium text-slate-700">{param.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) => onUpdateParam(selectedNode.id, param.key, e.target.checked)}
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                    </label>
                  );
                }

                const numVal = Number(val);
                return (
                  <div key={param.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-slate-700 truncate">
                        {param.label}
                      </label>
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          value={numVal}
                          min={param.min}
                          max={param.max}
                          step={param.step ?? 'any'}
                          onChange={(e) => {
                            const parsed = parseFloat(e.target.value);
                            if (!Number.isNaN(parsed)) {
                              onUpdateParam(selectedNode.id, param.key, parsed);
                            }
                          }}
                          className="w-20 px-2 py-0.5 text-right text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                        />
                        {param.unit && (
                          <span className="text-[11px] font-mono text-slate-400 w-7">
                            {param.unit}
                          </span>
                        )}
                      </div>
                    </div>
                    <input
                      type="range"
                      min={param.min ?? 0}
                      max={param.max ?? 100}
                      step={param.step ?? 1}
                      value={numVal}
                      onChange={(e) =>
                        onUpdateParam(selectedNode.id, param.key, parseFloat(e.target.value))
                      }
                      className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Measured Output Telemetry */}
        {nodeRes && (
          <div className="pt-3 border-t border-slate-200">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Output Measurements
            </h3>
            <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-100 text-xs">
              <div className="px-3 py-1.5 flex items-center justify-between">
                <span className="text-slate-500">Signal Mode</span>
                <span className="font-mono text-slate-900">
                  {nodeRes.buffer.isComplex ? 'Complex I/Q' : 'Real'}
                </span>
              </div>
              <div className="px-3 py-1.5 flex items-center justify-between">
                <span className="text-slate-500">Peak Freq</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatFreq(nodeRes.metrics.peakFreqHz)}
                </span>
              </div>
              <div className="px-3 py-1.5 flex items-center justify-between">
                <span className="text-slate-500">Peak Power</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {nodeRes.metrics.peakDb.toFixed(2)} dB
                </span>
              </div>
              <div className="px-3 py-1.5 flex items-center justify-between">
                <span className="text-slate-500">99% OBW</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatFreq(nodeRes.metrics.obw99Hz)}
                </span>
              </div>
              <div className="px-3 py-1.5 flex items-center justify-between">
                <span className="text-slate-500">RMS / PAPR</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {nodeRes.metrics.rms.toFixed(3)} V · {nodeRes.metrics.paprDb.toFixed(1)} dB
                </span>
              </div>
              {nodeRes.metrics.evmPercent !== undefined && (
                <div className="px-3 py-1.5 flex items-center justify-between">
                  <span className="text-slate-500">EVM / MER</span>
                  <span className="font-mono tabular-nums font-medium text-blue-700">
                    {nodeRes.metrics.evmPercent.toFixed(2)}% · {nodeRes.metrics.merDb?.toFixed(1)} dB
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="p-3 border-t border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => onDeleteNode(selectedNode.id)}
          className="w-full px-3 py-1.5 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-md transition-colors inline-flex items-center justify-center gap-1.5"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Remove Block
        </button>
      </div>
    </aside>
  );
};
