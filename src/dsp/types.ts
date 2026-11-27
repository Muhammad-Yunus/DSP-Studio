export type BlockCategory =
  | 'sources'
  | 'modulation'
  | 'filters'
  | 'channel'
  | 'math'
  | 'analyzers';

export type WindowType = 'hann' | 'hamming' | 'blackman' | 'rectangular';

export interface PortDef {
  id: string;
  label: string;
  kind: 'input' | 'output';
}

export interface ParamOption {
  value: string;
  label: string;
}

export interface ParamDef {
  key: string;
  label: string;
  type: 'number' | 'select' | 'boolean';
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: ParamOption[];
  defaultValue: number | string | boolean;
}

export interface BlockDefinition {
  type: string;
  name: string;
  shortDesc: string;
  category: BlockCategory;
  inputs: PortDef[];
  outputs: PortDef[];
  params: ParamDef[];
}

export interface FlowNode {
  id: string;
  type: string;
  x: number;
  y: number;
  label?: string;
  params: Record<string, number | string | boolean>;
}

export interface FlowEdge {
  id: string;
  fromNodeId: string;
  fromPortId: string;
  toNodeId: string;
  toPortId: string;
}

export interface SignalBuffer {
  i: Float64Array;
  q: Float64Array;
  sampleRate: number;
  isComplex: boolean;
  modOrder?: number; // 2=BPSK, 4=QPSK, 16=16-QAM, 64=64-QAM
  sps?: number; // samples per symbol
  symbolOffset?: number;
}

export interface SimulationConfig {
  sampleRate: number;
  numSamples: number;
  fftSize: number;
  windowType: WindowType;
  twoSidedSpectrum: boolean;
  seedOffset: number;
}

export interface SpectrumData {
  freqs: number[];
  magsDb: number[];
  peakFreq: number;
  peakDb: number;
  noiseFloorDb: number;
  obw99Hz: number;
  totalPowerDb: number;
  isComplex: boolean;
}

export interface ConstellationPoint {
  i: number;
  q: number;
  idealI: number;
  idealQ: number;
}

export interface ConstellationData {
  points: ConstellationPoint[];
  idealGrid: { i: number; q: number }[];
  evmPercent: number;
  evmDb: number;
  merDb: number;
  modOrder: number;
}

export interface NodeMetrics {
  rms: number;
  peak: number;
  paprDb: number;
  peakFreqHz: number;
  peakDb: number;
  obw99Hz: number;
  evmPercent?: number;
  merDb?: number;
}

export interface NodeSimResult {
  nodeId: string;
  buffer: SignalBuffer;
  spectrum: SpectrumData;
  constellation: ConstellationData;
  metrics: NodeMetrics;
}

export interface SimulationResult {
  success: boolean;
  error?: string;
  executionOrder: string[];
  nodeResults: Record<string, NodeSimResult>;
  elapsedMs: number;
  runCount: number;
}

export interface DspPreset {
  id: string;
  name: string;
  subtitle: string;
  config: Partial<SimulationConfig>;
  nodes: FlowNode[];
  edges: FlowEdge[];
  probeAId: string;
  probeBId: string | null;
}
