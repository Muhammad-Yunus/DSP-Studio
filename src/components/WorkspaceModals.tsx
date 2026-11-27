import React, { useState } from 'react';
import { Check, Copy, Download, Upload, X } from 'lucide-react';
import { CATEGORY_META, DSP_BLOCKS } from '../dsp/blocks';
import { DSP_PRESETS } from '../dsp/presets';
import { DspPreset, FlowEdge, FlowNode, SimulationConfig } from '../dsp/types';

export type ModalTab = 'presets' | 'reference' | 'export' | null;

interface WorkspaceModalsProps {
  activeModal: ModalTab;
  onClose: () => void;
  onLoadPreset: (preset: DspPreset) => void;
  nodes: FlowNode[];
  edges: FlowEdge[];
  config: SimulationConfig;
  onImportGraph: (data: { nodes: FlowNode[]; edges: FlowEdge[]; config?: Partial<SimulationConfig> }) => void;
}

export const WorkspaceModals: React.FC<WorkspaceModalsProps> = ({
  activeModal,
  onClose,
  onLoadPreset,
  nodes,
  edges,
  config,
  onImportGraph,
}) => {
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  if (!activeModal) return null;

  const exportedJson = JSON.stringify({ config, nodes, edges }, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportedJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([exportedJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dsp-studio-flow.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = () => {
    try {
      const parsed = JSON.parse(importText);
      if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
        setImportError('Invalid JSON structure: missing nodes or edges array.');
        return;
      }
      setImportError(null);
      onImportGraph(parsed);
      setImportText('');
      onClose();
    } catch {
      setImportError('Failed to parse JSON. Check syntax and try again.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            {activeModal === 'presets'
              ? 'Engineering Signal Presets'
              : activeModal === 'reference'
                ? 'DSP Block & Analyzer Reference'
                : 'Export / Import Signal Flow'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {activeModal === 'presets' && (
            <div className="space-y-2.5">
              {DSP_PRESETS.map((preset) => (
                <div
                  key={preset.id}
                  className="p-3.5 border border-slate-200 hover:border-blue-500 rounded-md flex items-center justify-between gap-4 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">{preset.name}</div>
                    <p className="mt-0.5 text-xs text-slate-500">{preset.subtitle}</p>
                    <div className="mt-1.5 text-[11px] font-mono text-slate-400">
                      {preset.nodes.length} blocks · {preset.edges.length} connections · Fs{' '}
                      {((preset.config.sampleRate ?? 48000) / 1000).toFixed(0)} kHz
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onLoadPreset(preset);
                      onClose();
                    }}
                    className="px-3.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    Load Circuit
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeModal === 'reference' && (
            <div className="space-y-6 text-xs text-slate-600 leading-relaxed">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Simulation &amp; FFT Methodology
                </h3>
                <p>
                  DSP Studio processes complex baseband buffers (<span className="font-mono">I + jQ</span>) in topological graph order.
                  Frequency-domain spectra are computed via an in-place Radix-2 Cooley-Tukey FFT with coherent window gain compensation.
                  For complex signals or two-sided view, frequencies span <span className="font-mono">-Fs/2</span> to <span className="font-mono">+Fs/2</span>;
                  for real signals in single-sided mode, power is folded onto <span className="font-mono">0</span> to <span className="font-mono">Fs/2</span>.
                </p>
              </div>

              {/* Digital I/Q Signal Mixer Reference Example & Illustration */}
              <div className="border border-slate-200 rounded-md p-4 bg-slate-50/70 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Reference Example: Digital I/Q Signal Mixer
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      Complex quadrature mixing multiplies an analytic baseband signal{' '}
                      <span className="font-mono text-slate-900">x[n] = I[n] + jQ[n]</span> by a digital NCO{' '}
                      <span className="font-mono text-slate-900">e^(j2πf_LO·n/Fs)</span> to shift frequency with single-sideband image rejection.
                    </p>
                  </div>
                  {(() => {
                    const iqPreset = DSP_PRESETS.find((p) => p.id === 'iq_mixer_ssb');
                    if (!iqPreset) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          onLoadPreset(iqPreset);
                          onClose();
                        }}
                        className="px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        Load I/Q Mixer Example
                      </button>
                    );
                  })()}
                </div>

                {/* SVG Schematic Illustration */}
                <div className="bg-white border border-slate-200 rounded-md p-3 overflow-x-auto">
                  <svg
                    viewBox="0 0 640 245"
                    className="w-full min-w-[500px] h-auto block"
                    role="img"
                    aria-label="Digital I/Q Signal Mixer Architecture and Spectrum Shift Diagram"
                  >
                    <defs>
                      <marker id="arrowBlue" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                        <path d="M0,0 L6,3 L0,6 Z" fill="#2563EB" />
                      </marker>
                      <marker id="arrowCyan" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                        <path d="M0,0 L6,3 L0,6 Z" fill="#0891B2" />
                      </marker>
                      <marker id="arrowSlate" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                        <path d="M0,0 L6,3 L0,6 Z" fill="#64748B" />
                      </marker>
                    </defs>

                    {/* Left Section: Quadrature Mixer Block Schematic */}
                    <text x="12" y="16" className="fill-slate-500 text-[10px] font-semibold uppercase tracking-wider">
                      1. Quadrature Complex Multiplier
                    </text>

                    {/* I_in rail */}
                    <text x="12" y="54" className="fill-blue-700 text-[11px] font-mono font-semibold">I_in[n]</text>
                    <line x1="60" y1="50" x2="152" y2="50" stroke="#2563EB" strokeWidth="1.6" markerEnd="url(#arrowBlue)" />
                    {/* Branch from I_in down to Q-branch mixer */}
                    <circle cx="96" cy="50" r="3" fill="#2563EB" />
                    <path d="M 96 50 L 96 142 L 152 142" fill="none" stroke="#2563EB" strokeWidth="1.4" markerEnd="url(#arrowBlue)" />

                    {/* Q_in rail */}
                    <text x="12" y="196" className="fill-cyan-700 text-[11px] font-mono font-semibold">Q_in[n]</text>
                    <line x1="60" y1="192" x2="152" y2="192" stroke="#0891B2" strokeWidth="1.6" markerEnd="url(#arrowCyan)" />
                    {/* Branch from Q_in up to I-branch mixer */}
                    <circle cx="114" cy="192" r="3" fill="#0891B2" />
                    <path d="M 114 192 L 114 96 L 152 96" fill="none" stroke="#0891B2" strokeWidth="1.4" markerEnd="url(#arrowCyan)" />

                    {/* 4 Multiplier Circles */}
                    {[
                      { y: 50, label: 'I·cos', color: '#2563EB' },
                      { y: 96, label: 'Q·sin', color: '#0891B2' },
                      { y: 142, label: 'I·sin', color: '#2563EB' },
                      { y: 192, label: 'Q·cos', color: '#0891B2' },
                    ].map((m, i) => (
                      <g key={i} transform={`translate(170, ${m.y})`}>
                        <circle r="12" fill="#FFFFFF" stroke={m.color} strokeWidth="1.6" />
                        <path d="M -4 -4 L 4 4 M 4 -4 L -4 4" stroke={m.color} strokeWidth="1.5" />
                        <text x="16" y="-5" className="fill-slate-500 text-[9px] font-mono">{m.label}</text>
                      </g>
                    ))}

                    {/* Digital NCO Box at bottom */}
                    <rect x="132" y="214" width="116" height="24" rx="4" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.2" />
                    <text x="190" y="230" textAnchor="middle" className="fill-slate-800 text-[10px] font-mono font-semibold">
                      NCO (ω₀ = 2πf_LO/Fs)
                    </text>

                    {/* NCO cos/sin feeds */}
                    <path d="M 164 214 L 164 205" fill="none" stroke="#64748B" strokeWidth="1.2" markerEnd="url(#arrowSlate)" />
                    <text x="180" y="212" className="fill-slate-500 text-[8.5px] font-mono">cos / sin</text>

                    {/* Multiplier outputs to Summers */}
                    <line x1="182" y1="50" x2="256" y2="66" stroke="#2563EB" strokeWidth="1.4" markerEnd="url(#arrowBlue)" />
                    <line x1="182" y1="96" x2="256" y2="80" stroke="#0891B2" strokeWidth="1.4" markerEnd="url(#arrowCyan)" />

                    <line x1="182" y1="142" x2="256" y2="158" stroke="#2563EB" strokeWidth="1.4" markerEnd="url(#arrowBlue)" />
                    <line x1="182" y1="192" x2="256" y2="174" stroke="#0891B2" strokeWidth="1.4" markerEnd="url(#arrowCyan)" />

                    {/* Top Subtractor for I_out */}
                    <g transform="translate(274, 73)">
                      <circle r="15" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.6" />
                      <text x="-6" y="-2" className="fill-blue-700 text-[10px] font-mono font-bold">+</text>
                      <text x="-5" y="10" className="fill-cyan-700 text-[11px] font-mono font-bold">−</text>
                    </g>
                    <line x1="289" y1="73" x2="342" y2="73" stroke="#2563EB" strokeWidth="1.6" markerEnd="url(#arrowBlue)" />
                    <text x="348" y="77" className="fill-blue-700 text-[11px] font-mono font-semibold">I_out[n]</text>

                    {/* Bottom Adder for Q_out */}
                    <g transform="translate(274, 166)">
                      <circle r="15" fill="#FFFFFF" stroke="#0891B2" strokeWidth="1.6" />
                      <text x="-6" y="-2" className="fill-blue-700 text-[10px] font-mono font-bold">+</text>
                      <text x="-6" y="10" className="fill-cyan-700 text-[10px] font-mono font-bold">+</text>
                    </g>
                    <line x1="289" y1="166" x2="342" y2="166" stroke="#0891B2" strokeWidth="1.6" markerEnd="url(#arrowCyan)" />
                    <text x="348" y="170" className="fill-cyan-700 text-[11px] font-mono font-semibold">Q_out[n]</text>

                    {/* Divider */}
                    <line x1="418" y1="12" x2="418" y2="232" stroke="#E2E8F0" strokeWidth="1" />

                    {/* Right Section: Frequency Domain Shift Illustration */}
                    <text x="434" y="16" className="fill-slate-500 text-[10px] font-semibold uppercase tracking-wider">
                      2. Frequency Domain (SSB)
                    </text>

                    {/* Top mini-spectrum: Input */}
                    <text x="434" y="42" className="fill-amber-600 text-[10px] font-mono font-medium">
                      Input Baseband (+2 kHz)
                    </text>
                    <line x1="434" y1="100" x2="626" y2="100" stroke="#CBD5E1" strokeWidth="1.2" />
                    <line x1="530" y1="50" x2="530" y2="104" stroke="#CBD5E1" strokeDasharray="3 2" strokeWidth="1" />
                    <text x="530" y="114" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">0 Hz</text>
                    <text x="442" y="114" className="fill-slate-400 text-[9px] font-mono">-Fs/2</text>
                    <text x="618" y="114" textAnchor="end" className="fill-slate-400 text-[9px] font-mono">+Fs/2</text>
                    {/* Input peak at +2 kHz */}
                    <path d="M 544 100 L 548 60 L 552 100" fill="rgba(217, 119, 6, 0.25)" stroke="#D97706" strokeWidth="1.6" />
                    <text x="556" y="64" className="fill-amber-700 text-[9px] font-mono">+f_bb</text>

                    {/* Shift Arrow */}
                    <path d="M 550 124 L 584 140" fill="none" stroke="#2563EB" strokeWidth="1.4" strokeDasharray="3 2" markerEnd="url(#arrowBlue)" />
                    <text x="574" y="129" className="fill-blue-600 text-[9px] font-mono">+f_LO</text>

                    {/* Bottom mini-spectrum: Mixed Output */}
                    <text x="434" y="150" className="fill-blue-700 text-[10px] font-mono font-medium">
                      Mixed Output (+10 kHz)
                    </text>
                    <line x1="434" y1="208" x2="626" y2="208" stroke="#CBD5E1" strokeWidth="1.2" />
                    <line x1="530" y1="158" x2="530" y2="212" stroke="#CBD5E1" strokeDasharray="3 2" strokeWidth="1" />
                    <text x="530" y="222" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">0 Hz</text>
                    <text x="442" y="222" className="fill-slate-400 text-[9px] font-mono">-Fs/2</text>
                    <text x="618" y="222" textAnchor="end" className="fill-slate-400 text-[9px] font-mono">+Fs/2</text>
                    {/* Suppressed image marker */}
                    <path d="M 480 208 L 484 198 L 488 208" fill="none" stroke="#CBD5E1" strokeDasharray="2 2" strokeWidth="1" />
                    <text x="466" y="194" className="fill-slate-400 text-[8.5px] font-mono">Image rejected</text>
                    {/* Output peak at +10 kHz */}
                    <path d="M 588 208 L 592 164 L 596 208" fill="rgba(37, 99, 235, 0.25)" stroke="#2563EB" strokeWidth="1.8" />
                    <text x="592" y="160" textAnchor="middle" className="fill-blue-700 text-[9px] font-mono font-semibold">f_bb+f_LO</text>
                  </svg>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono bg-white border border-slate-200 rounded-md p-2.5 text-slate-700">
                  <div>I_out[n] = I[n]·cos(ω₀n) − Q[n]·sin(ω₀n)</div>
                  <div>Q_out[n] = I[n]·sin(ω₀n) + Q[n]·cos(ω₀n)</div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Block Library Summary ({DSP_BLOCKS.length} Blocks)
                </h3>
                <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                  {DSP_BLOCKS.map((b) => (
                    <div key={b.type} className="px-3 py-2 flex items-baseline justify-between gap-4">
                      <div>
                        <span className="font-semibold text-slate-900">{b.name}</span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className="text-slate-500">{b.shortDesc}</span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0">
                        {CATEGORY_META[b.category].shortLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeModal === 'export' && (
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Current Flow Graph JSON
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="px-2.5 py-1 text-xs font-medium border border-slate-200 hover:border-slate-300 rounded text-slate-700 inline-flex items-center gap-1"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="px-2.5 py-1 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                  </div>
                </div>
                <pre className="p-3 bg-slate-50 border border-slate-200 rounded-md text-[11px] font-mono text-slate-700 max-h-44 overflow-auto">
                  {exportedJson}
                </pre>
              </div>

              <div className="pt-4 border-t border-slate-200">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Import JSON Flow
                </h3>
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder='Paste exported JSON {"nodes": [...], "edges": [...]}'
                  rows={4}
                  className="w-full p-2.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                />
                {importError && (
                  <p className="mt-1.5 text-xs text-rose-600">{importError}</p>
                )}
                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={handleImportSubmit}
                    disabled={!importText.trim()}
                    className="px-3.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-md inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import &amp; Run
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
