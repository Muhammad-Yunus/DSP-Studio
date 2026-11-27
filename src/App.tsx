import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Play, RotateCcw, Square } from 'lucide-react';
import { AiChatDrawer, GeneratedFlowPayload } from './components/AiChatDrawer';
import { BlockCatalog } from './components/BlockCatalog';
import { BlockInspector } from './components/BlockInspector';
import { FlowCanvas } from './components/FlowCanvas';
import { SignalAnalyzer } from './components/SignalAnalyzer';
import { ModalTab, WorkspaceModals } from './components/WorkspaceModals';
import { BLOCK_MAP, createDefaultParams } from './dsp/blocks';
import { runDspSimulation } from './dsp/engine';
import { DSP_PRESETS } from './dsp/presets';
import {
  DspPreset,
  FlowEdge,
  FlowNode,
  SimulationConfig,
  SimulationResult,
  WindowType,
} from './dsp/types';

const INITIAL_PRESET = DSP_PRESETS[0];

const DEFAULT_CONFIG: SimulationConfig = {
  sampleRate: INITIAL_PRESET.config.sampleRate ?? 48000,
  numSamples: INITIAL_PRESET.config.numSamples ?? 4096,
  fftSize: INITIAL_PRESET.config.fftSize ?? 2048,
  windowType: INITIAL_PRESET.config.windowType ?? 'hann',
  twoSidedSpectrum: INITIAL_PRESET.config.twoSidedSpectrum ?? true,
  seedOffset: 0,
};

export default function App() {
  const [nodes, setNodes] = useState<FlowNode[]>(() => INITIAL_PRESET.nodes);
  const [edges, setEdges] = useState<FlowEdge[]>(() => INITIAL_PRESET.edges);
  const [config, setConfig] = useState<SimulationConfig>(DEFAULT_CONFIG);
  const [activePresetId, setActivePresetId] = useState<string>(INITIAL_PRESET.id);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(INITIAL_PRESET.probeAId);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [probeAId, setProbeAId] = useState<string | null>(INITIAL_PRESET.probeAId);
  const [probeBId, setProbeBId] = useState<string | null>(INITIAL_PRESET.probeBId);

  const [autoRun, setAutoRun] = useState(true);
  const [liveMode, setLiveMode] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ModalTab>(null);

  const runCounterRef = useRef(1);
  const [simResult, setSimResult] = useState<SimulationResult>(() =>
    runDspSimulation(INITIAL_PRESET.nodes, INITIAL_PRESET.edges, DEFAULT_CONFIG, 1)
  );
  const [isDirty, setIsDirty] = useState(false);

  const executeSimulation = useCallback(
    (
      nextNodes: FlowNode[],
      nextEdges: FlowEdge[],
      nextConfig: SimulationConfig,
      incrementSeed = false
    ) => {
      const cfg = incrementSeed
        ? { ...nextConfig, seedOffset: nextConfig.seedOffset + 1 }
        : nextConfig;
      if (incrementSeed) {
        setConfig(cfg);
      }
      runCounterRef.current += 1;
      const result = runDspSimulation(nextNodes, nextEdges, cfg, runCounterRef.current);
      setSimResult(result);
      setIsDirty(false);
    },
    []
  );

  // Auto-run when graph or config changes
  useEffect(() => {
    if (!autoRun) {
      setIsDirty(true);
      return;
    }
    const result = runDspSimulation(nodes, edges, config, runCounterRef.current);
    setSimResult(result);
    setIsDirty(false);
  }, [nodes, edges, config, autoRun]);

  // Live continuous benchtop sweep mode
  useEffect(() => {
    if (!liveMode) return;
    const timer = window.setInterval(() => {
      setConfig((prev) => ({ ...prev, seedOffset: prev.seedOffset + 1 }));
    }, 180);
    return () => window.clearInterval(timer);
  }, [liveMode]);

  const handleLoadPreset = useCallback(
    (preset: DspPreset) => {
      setLiveMode(false);
      setActivePresetId(preset.id);
      const nextNodes = preset.nodes.map((n) => ({ ...n, params: { ...n.params } }));
      const nextEdges = preset.edges.map((e) => ({ ...e }));
      const nextConfig: SimulationConfig = {
        ...DEFAULT_CONFIG,
        ...preset.config,
        seedOffset: 0,
      };
      setNodes(nextNodes);
      setEdges(nextEdges);
      setConfig(nextConfig);
      setProbeAId(preset.probeAId);
      setProbeBId(preset.probeBId);
      setSelectedNodeId(preset.probeAId);
      setSelectedEdgeId(null);
      executeSimulation(nextNodes, nextEdges, nextConfig, false);
    },
    [executeSimulation]
  );

  const handleAddBlock = useCallback(
    (type: string, customX?: number, customY?: number) => {
      const def = BLOCK_MAP[type];
      if (!def) return;
      const id = `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const offsetIdx = nodes.length % 6;
      const x = customX ?? 120 + offsetIdx * 45;
      const y = customY ?? 90 + (nodes.length % 4) * 55;
      const newNode: FlowNode = {
        id,
        type,
        x,
        y,
        params: createDefaultParams(type),
      };
      setNodes((prev) => [...prev, newNode]);
      setSelectedNodeId(id);
      setSelectedEdgeId(null);
      if (!probeAId) setProbeAId(id);
    },
    [nodes.length, probeAId]
  );

  const handleMoveNode = useCallback((id: string, x: number, y: number) => {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, x, y } : n)));
  }, []);

  const handleConnect = useCallback(
    (fromNodeId: string, fromPortId: string, toNodeId: string, toPortId: string) => {
      if (fromNodeId === toNodeId) return;
      setEdges((prev) => {
        // Replace any existing connection on the exact target input port
        const filtered = prev.filter(
          (e) => !(e.toNodeId === toNodeId && e.toPortId === toPortId)
        );
        return [
          ...filtered,
          {
            id: `edge_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
            fromNodeId,
            fromPortId,
            toNodeId,
            toPortId,
          },
        ];
      });
    },
    []
  );

  const handleDeleteNode = useCallback(
    (id: string) => {
      setNodes((prev) => prev.filter((n) => n.id !== id));
      setEdges((prev) => prev.filter((e) => e.fromNodeId !== id && e.toNodeId !== id));
      if (selectedNodeId === id) setSelectedNodeId(null);
      if (probeAId === id) setProbeAId(null);
      if (probeBId === id) setProbeBId(null);
    },
    [selectedNodeId, probeAId, probeBId]
  );

  const handleDeleteEdge = useCallback(
    (id: string) => {
      setEdges((prev) => prev.filter((e) => e.id !== id));
      if (selectedEdgeId === id) setSelectedEdgeId(null);
    },
    [selectedEdgeId]
  );

  const handleUpdateParam = useCallback(
    (nodeId: string, key: string, value: number | string | boolean) => {
      setNodes((prev) =>
        prev.map((n) =>
          n.id === nodeId ? { ...n, params: { ...n.params, [key]: value } } : n
        )
      );
    },
    []
  );

  const handleUpdateLabel = useCallback((nodeId: string, label: string) => {
    setNodes((prev) => prev.map((n) => (n.id === nodeId ? { ...n, label } : n)));
  }, []);

  const handleClearCanvas = useCallback(() => {
    setLiveMode(false);
    setNodes([]);
    setEdges([]);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setProbeAId(null);
    setProbeBId(null);
  }, []);

  const handleImportGraph = useCallback(
    (data: { nodes: FlowNode[]; edges: FlowEdge[]; config?: Partial<SimulationConfig> }) => {
      setLiveMode(false);
      const nextCfg = { ...config, ...data.config };
      setNodes(data.nodes);
      setEdges(data.edges);
      setConfig(nextCfg);
      const firstId = data.nodes[data.nodes.length - 1]?.id ?? null;
      setProbeAId(firstId);
      setProbeBId(null);
      setSelectedNodeId(firstId);
      executeSimulation(data.nodes, data.edges, nextCfg, false);
    },
    [config, executeSimulation]
  );

  const handleApplyGeneratedFlow = useCallback(
    (flow: GeneratedFlowPayload) => {
      setLiveMode(false);
      const nextNodes = flow.nodes.map((n) => ({ ...n, params: { ...n.params } }));
      const nextEdges = flow.edges.map((e) => ({ ...e }));
      const nextConfig: SimulationConfig = {
        ...DEFAULT_CONFIG,
        ...flow.config,
        seedOffset: 0,
      };
      setNodes(nextNodes);
      setEdges(nextEdges);
      setConfig(nextConfig);
      setProbeAId(flow.probeAId || nextNodes[nextNodes.length - 1]?.id || null);
      setProbeBId(flow.probeBId || null);
      setSelectedNodeId(flow.probeAId || nextNodes[0]?.id || null);
      setSelectedEdgeId(null);
      executeSimulation(nextNodes, nextEdges, nextConfig, false);
    },
    [executeSimulation]
  );

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      {/* Top Bar: Strict 3-Zone Contract */}
      <header className="h-13 px-5 bg-white border-b border-slate-200 flex items-center justify-between gap-8 shrink-0">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#workbench"
          onClick={(e) => {
            e.preventDefault();
            setActiveModal(null);
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          DSP Studio
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
              activeModal === null ? 'text-slate-900 underline underline-offset-4 decoration-blue-600 decoration-2' : ''
            }`}
          >
            Workbench
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('presets')}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Presets
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('reference')}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Block Reference
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('export')}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Export / Import
          </button>
        </nav>

        {/* Zone 3: Primary Action CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => executeSimulation(nodes, edges, config, true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Run Simulation
          </button>
        </div>
      </header>

      {/* Calibration & Simulation Toolbar */}
      <div className="h-10 px-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4 text-xs shrink-0 overflow-x-auto">
        <div className="flex items-center gap-3 shrink-0">
          <label className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-slate-500 font-medium">Circuit</span>
            <select
              value={activePresetId}
              onChange={(e) => {
                const found = DSP_PRESETS.find((p) => p.id === e.target.value);
                if (found) handleLoadPreset(found);
              }}
              className="px-2 py-1 text-xs font-medium bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:border-blue-600"
            >
              {DSP_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <span className="text-slate-300" aria-hidden="true">|</span>

          <label className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-slate-500">Fs</span>
            <select
              value={config.sampleRate}
              onChange={(e) =>
                setConfig((c) => ({ ...c, sampleRate: Number(e.target.value) }))
              }
              className="px-1.5 py-1 font-mono tabular-nums bg-white border border-slate-200 rounded text-slate-800"
            >
              <option value={24000}>24 kHz</option>
              <option value={48000}>48 kHz</option>
              <option value={96000}>96 kHz</option>
              <option value={192000}>192 kHz</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-slate-500">FFT</span>
            <select
              value={config.fftSize}
              onChange={(e) =>
                setConfig((c) => ({ ...c, fftSize: Number(e.target.value) }))
              }
              className="px-1.5 py-1 font-mono tabular-nums bg-white border border-slate-200 rounded text-slate-800"
            >
              <option value={512}>512</option>
              <option value={1024}>1024</option>
              <option value={2048}>2048</option>
              <option value={4096}>4096</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-slate-500">Window</span>
            <select
              value={config.windowType}
              onChange={(e) =>
                setConfig((c) => ({ ...c, windowType: e.target.value as WindowType }))
              }
              className="px-1.5 py-1 bg-white border border-slate-200 rounded text-slate-800"
            >
              <option value="hann">Hann</option>
              <option value="hamming">Hamming</option>
              <option value="blackman">Blackman</option>
              <option value="rectangular">Rect</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-slate-500">Axis</span>
            <select
              value={config.twoSidedSpectrum ? 'two' : 'one'}
              onChange={(e) =>
                setConfig((c) => ({ ...c, twoSidedSpectrum: e.target.value === 'two' }))
              }
              className="px-1.5 py-1 bg-white border border-slate-200 rounded text-slate-800"
            >
              <option value="two">±Fs/2</option>
              <option value="one">0..Fs/2</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="flex items-center gap-1.5 text-slate-700 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={autoRun}
              onChange={(e) => setAutoRun(e.target.checked)}
              className="w-3.5 h-3.5 accent-blue-600 rounded"
            />
            <span>Auto-Run</span>
          </label>

          <button
            type="button"
            onClick={() => setLiveMode((v) => !v)}
            className={`px-2.5 py-1 text-xs font-medium border rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap ${
              liveMode
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            {liveMode ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3" />}
            {liveMode ? 'Stop Live' : 'Live Sweep'}
          </button>

          <button
            type="button"
            onClick={handleClearCanvas}
            className="px-2.5 py-1 text-xs font-medium bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            Clear
          </button>

          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            className={`px-2.5 py-1 text-xs font-medium border rounded transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              chatOpen
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-700 border-slate-200 hover:border-blue-500 hover:text-blue-700'
            }`}
          >
            <MessageSquare className="w-3 h-3" />
            AI Flow Chat
          </button>

          <span className="text-slate-300" aria-hidden="true">|</span>

          <div className="text-[11px] font-mono tabular-nums whitespace-nowrap">
            {!simResult.success ? (
              <span className="text-rose-600 font-medium">✖ {simResult.error}</span>
            ) : isDirty ? (
              <span className="text-amber-600 font-medium">▲ Pending Run</span>
            ) : (
              <span className="text-slate-600">
                ● Nominal · {simResult.elapsedMs.toFixed(1)} ms · {nodes.length} blocks
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main 3-Column Workbench */}
      <div className="flex-1 min-h-0 flex">
        <BlockCatalog onAddBlock={(type) => handleAddBlock(type)} />

        <div className="flex-1 min-w-0 flex flex-col">
          <FlowCanvas
            nodes={nodes}
            edges={edges}
            selectedNodeId={selectedNodeId}
            selectedEdgeId={selectedEdgeId}
            probeAId={probeAId}
            probeBId={probeBId}
            simResult={simResult}
            isSimActive={simResult.success && nodes.length > 0}
            onSelectNode={setSelectedNodeId}
            onSelectEdge={setSelectedEdgeId}
            onMoveNode={handleMoveNode}
            onDropNewBlock={handleAddBlock}
            onConnect={handleConnect}
            onDeleteNode={handleDeleteNode}
            onDeleteEdge={handleDeleteEdge}
            onSetProbeA={setProbeAId}
            onSetProbeB={setProbeBId}
          />
        </div>

        <BlockInspector
          selectedNode={selectedNode}
          nodes={nodes}
          probeAId={probeAId}
          probeBId={probeBId}
          simResult={simResult}
          onUpdateParam={handleUpdateParam}
          onUpdateLabel={handleUpdateLabel}
          onDeleteNode={handleDeleteNode}
          onSelectNode={setSelectedNodeId}
          onSetProbeA={setProbeAId}
          onSetProbeB={setProbeBId}
        />

        <AiChatDrawer
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          nodes={nodes}
          edges={edges}
          config={config}
          onApplyFlow={handleApplyGeneratedFlow}
        />
      </div>

      {/* Multi-Domain Analyzer Dock */}
      <SignalAnalyzer
        nodes={nodes}
        probeAId={probeAId}
        probeBId={probeBId}
        results={simResult.nodeResults}
        onChangeProbeA={setProbeAId}
        onChangeProbeB={setProbeBId}
      />

      {/* Modals */}
      <WorkspaceModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        onLoadPreset={handleLoadPreset}
        nodes={nodes}
        edges={edges}
        config={config}
        onImportGraph={handleImportGraph}
      />
    </div>
  );
}
