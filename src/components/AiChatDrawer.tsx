import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, MessageSquare, Play, RotateCcw, Send, X } from 'lucide-react';
import { BLOCK_MAP } from '../dsp/blocks';
import { FlowEdge, FlowNode, SimulationConfig } from '../dsp/types';

export interface GeneratedFlowPayload {
  title: string;
  probeAId: string;
  probeBId: string | null;
  config: Partial<SimulationConfig>;
  nodes: FlowNode[];
  edges: FlowEdge[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  flow?: GeneratedFlowPayload | null;
  applied?: boolean;
}

interface AiChatDrawerProps {
  open: boolean;
  onClose: () => void;
  nodes: FlowNode[];
  edges: FlowEdge[];
  config: SimulationConfig;
  onApplyFlow: (flow: GeneratedFlowPayload) => void;
}

const STARTER_PROMPTS = [
  'Buat chain 16-QAM dengan Phase Noise, AWGN SNR 18 dB, dan Matched RRC filter',
  'Rangkaian Multi-Tone 1.5 kHz + 7 kHz + 14 kHz difilter FIR Lowpass 3.5 kHz',
  'Simulasi OFDM TX melewati PA Nonlinearity dan Multipath Fading',
  'Digital I/Q Mixer menggeser sinyal 2 kHz sebesar +10 kHz SSB',
];

export const AiChatDrawer: React.FC<AiChatDrawerProps> = ({
  open,
  onClose,
  nodes,
  edges,
  config,
  onApplyFlow,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Jelaskan rangkaian DSP atau skenario RF yang ingin disimulasikan. Saya akan merancang blok, parameter, dan koneksi kabelnya agar langsung bisa dijalankan di kanvas.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoApply, setAutoApply] = useState(true);

  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, loading]);

  if (!open) return null;

  const sendMessage = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!promptText) setInput('');
    setError(null);
    setLoading(true);

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, text: m.text }));

      const currentGraph =
        nodes.length > 0
          ? {
              sampleRate: config.sampleRate,
              fftSize: config.fftSize,
              nodes: nodes.map((n) => ({
                id: n.id,
                type: n.type,
                label: n.label,
                params: n.params,
              })),
              edges: edges.map((e) => ({
                from: `${e.fromNodeId}:${e.fromPortId}`,
                to: `${e.toNodeId}:${e.toPortId}`,
              })),
            }
          : null;

      const res = await fetch('/api/dsp-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiMessages,
          currentGraph,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Request failed with status ${res.status}`);
      }

      const generatedFlow: GeneratedFlowPayload | null = data.flow ?? null;
      let appliedNow = false;
      if (generatedFlow && autoApply) {
        onApplyFlow(generatedFlow);
        appliedNow = true;
      }

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: String(data.reply || 'Rangkaian selesai dibuat.'),
        flow: generatedFlow,
        applied: appliedNow,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to contact AI Flow Assistant.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleApplyClick = (msgId: string, flow: GeneratedFlowPayload) => {
    onApplyFlow(flow);
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, applied: true } : m))
    );
  };

  const handleResetChat = () => {
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        text: 'Sesi chat direset. Jelaskan rangkaian DSP baru atau modifikasi blok yang kamu inginkan.',
      },
    ]);
    setError(null);
  };

  return (
    <aside
      aria-label="AI Flow Assistant"
      className="w-[340px] shrink-0 bg-white border-l border-slate-200 flex flex-col h-full"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-blue-600 shrink-0" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700 truncate">
            AI Flow Assistant
          </h2>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleResetChat}
            title="Reset conversation"
            aria-label="Reset conversation"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close AI Assistant"
            aria-label="Close AI Assistant"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Auto-apply option strip */}
      <div className="px-3.5 py-1.5 border-b border-slate-100 bg-white flex items-center justify-between text-[11px] text-slate-500">
        <span>Auto-apply flow to canvas</span>
        <input
          type="checkbox"
          checked={autoApply}
          onChange={(e) => setAutoApply(e.target.checked)}
          aria-label="Auto-apply generated flow to canvas"
          className="w-3.5 h-3.5 accent-blue-600 rounded"
        />
      </div>

      {/* Message History */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/50">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[92%] rounded-lg px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-blue-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-800'
              }`}
            >
              {m.text}
            </div>

            {m.flow && (
              <div className="mt-2 w-full bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {m.flow.title}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                      {m.flow.nodes.length} blocks · {m.flow.edges.length} wires · Fs{' '}
                      {((m.flow.config.sampleRate ?? 48000) / 1000).toFixed(0)} kHz
                    </div>
                  </div>
                </div>

                {/* Compact Block Chain Preview */}
                <div className="text-[11px] font-mono text-slate-600 bg-slate-50 border border-slate-100 rounded p-2 flex flex-wrap items-center gap-1">
                  {m.flow.nodes.map((n, idx) => (
                    <React.Fragment key={n.id}>
                      <span className="text-slate-800">
                        {n.label || BLOCK_MAP[n.type]?.name || n.type}
                      </span>
                      {idx < m.flow!.nodes.length - 1 && (
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                      )}
                    </React.Fragment>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => handleApplyClick(m.id, m.flow!)}
                  className={`w-full px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center justify-center gap-1.5 ${
                    m.applied
                      ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  {m.applied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Applied to Canvas (Re-apply)
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current" />
                      Apply to Canvas &amp; Run
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        ))}

        {/* Starter Prompts when chat has only welcome message */}
        {messages.length === 1 && !loading && (
          <div className="pt-2 space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Quick Prompts
            </div>
            {STARTER_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => sendMessage(p)}
                className="w-full text-left px-2.5 py-2 text-xs bg-white border border-slate-200 hover:border-blue-500 rounded-md text-slate-700 transition-colors leading-snug"
              >
                {p}
              </button>
            ))}
          </div>
        )}

        {loading && (
          <div className="flex items-start">
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-500">
              Synthesizing DSP chain...
            </div>
          </div>
        )}

        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-md p-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div ref={listEndRef} />
      </div>

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="p-3 border-t border-slate-200 bg-white space-y-2"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          placeholder="Contoh: Buat filter bandpass 4-8 kHz untuk sinyal chirp..."
          rows={2}
          disabled={loading}
          className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white resize-none"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] text-slate-400">Enter to send · Shift+Enter newline</span>
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Send className="w-3 h-3" />
            Generate
          </button>
        </div>
      </form>
    </aside>
  );
};
