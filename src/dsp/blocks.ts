import type { BlockCategory, BlockDefinition } from './types.ts';

export const CATEGORY_META: Record<
  BlockCategory,
  { label: string; shortLabel: string; accentColor: string; dotColor: string }
> = {
  sources: {
    label: 'Signal Sources',
    shortLabel: 'Sources',
    accentColor: 'text-blue-700',
    dotColor: 'bg-blue-600',
  },
  modulation: {
    label: 'Modulation & Coding',
    shortLabel: 'Modulation',
    accentColor: 'text-cyan-700',
    dotColor: 'bg-cyan-600',
  },
  filters: {
    label: 'FIR & Pulse Filters',
    shortLabel: 'Filters',
    accentColor: 'text-teal-700',
    dotColor: 'bg-teal-600',
  },
  channel: {
    label: 'RF & Channel Models',
    shortLabel: 'RF / Channel',
    accentColor: 'text-amber-700',
    dotColor: 'bg-amber-600',
  },
  math: {
    label: 'Math & Signal Ops',
    shortLabel: 'Math Ops',
    accentColor: 'text-slate-700',
    dotColor: 'bg-slate-600',
  },
  analyzers: {
    label: 'Analysis Sinks',
    shortLabel: 'Analyzers',
    accentColor: 'text-indigo-700',
    dotColor: 'bg-indigo-600',
  },
};

export const DSP_BLOCKS: BlockDefinition[] = [
  // SOURCES
  {
    type: 'sine_osc',
    name: 'Sine / Complex Tone',
    shortDesc: 'Single-frequency real cosine or complex exp(j2πft)',
    category: 'sources',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'freq', label: 'Frequency', type: 'number', min: -24000, max: 24000, step: 50, unit: 'Hz', defaultValue: 2000 },
      { key: 'amp', label: 'Amplitude', type: 'number', min: 0.01, max: 5, step: 0.05, unit: 'V', defaultValue: 1.0 },
      { key: 'phase', label: 'Phase', type: 'number', min: -180, max: 180, step: 5, unit: 'deg', defaultValue: 0 },
      {
        key: 'complex',
        label: 'Signal Mode',
        type: 'select',
        options: [
          { value: 'real', label: 'Real Cosine' },
          { value: 'complex', label: 'Complex I/Q' },
        ],
        defaultValue: 'real',
      },
    ],
  },
  {
    type: 'multi_tone',
    name: 'Multi-Tone Sum',
    shortDesc: 'Combines up to 3 independent sinusoidal tones',
    category: 'sources',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'f1', label: 'Tone 1 Freq', type: 'number', min: 50, max: 24000, step: 100, unit: 'Hz', defaultValue: 1200 },
      { key: 'a1', label: 'Tone 1 Amp', type: 'number', min: 0, max: 2, step: 0.05, unit: 'V', defaultValue: 1.0 },
      { key: 'f2', label: 'Tone 2 Freq', type: 'number', min: 50, max: 24000, step: 100, unit: 'Hz', defaultValue: 5500 },
      { key: 'a2', label: 'Tone 2 Amp', type: 'number', min: 0, max: 2, step: 0.05, unit: 'V', defaultValue: 0.7 },
      { key: 'f3', label: 'Tone 3 Freq', type: 'number', min: 50, max: 24000, step: 100, unit: 'Hz', defaultValue: 10500 },
      { key: 'a3', label: 'Tone 3 Amp', type: 'number', min: 0, max: 2, step: 0.05, unit: 'V', defaultValue: 0.5 },
    ],
  },
  {
    type: 'chirp_gen',
    name: 'Linear Chirp',
    shortDesc: 'Wideband swept frequency test signal',
    category: 'sources',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'fStart', label: 'Start Freq', type: 'number', min: 0, max: 24000, step: 100, unit: 'Hz', defaultValue: 200 },
      { key: 'fStop', label: 'Stop Freq', type: 'number', min: 100, max: 24000, step: 100, unit: 'Hz', defaultValue: 18000 },
      { key: 'amp', label: 'Amplitude', type: 'number', min: 0.05, max: 5, step: 0.05, unit: 'V', defaultValue: 1.0 },
    ],
  },
  {
    type: 'square_gen',
    name: 'Square / Pulse Wave',
    shortDesc: 'Harmonic-rich square or pulse oscillator',
    category: 'sources',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'freq', label: 'Frequency', type: 'number', min: 50, max: 12000, step: 50, unit: 'Hz', defaultValue: 1000 },
      { key: 'duty', label: 'Duty Cycle', type: 'number', min: 5, max: 95, step: 5, unit: '%', defaultValue: 50 },
      { key: 'amp', label: 'Amplitude', type: 'number', min: 0.1, max: 5, step: 0.1, unit: 'V', defaultValue: 1.0 },
    ],
  },
  {
    type: 'noise_gen',
    name: 'White Noise',
    shortDesc: 'Zero-mean Gaussian or uniform broadband noise',
    category: 'sources',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'rms', label: 'RMS Level', type: 'number', min: 0.001, max: 2, step: 0.02, unit: 'V', defaultValue: 0.2 },
      {
        key: 'complex',
        label: 'Noise Mode',
        type: 'select',
        options: [
          { value: 'complex', label: 'Complex I/Q' },
          { value: 'real', label: 'Real' },
        ],
        defaultValue: 'complex',
      },
    ],
  },

  // MODULATION
  {
    type: 'qam_tx',
    name: 'QAM / PSK Transmitter',
    shortDesc: 'PRBS mapper + Root-Raised Cosine pulse shaping',
    category: 'modulation',
    inputs: [],
    outputs: [{ id: 'out', label: 'I/Q', kind: 'output' }],
    params: [
      {
        key: 'modOrder',
        label: 'Modulation',
        type: 'select',
        options: [
          { value: '2', label: 'BPSK' },
          { value: '4', label: 'QPSK' },
          { value: '16', label: '16-QAM' },
          { value: '64', label: '64-QAM' },
        ],
        defaultValue: '16',
      },
      { key: 'sps', label: 'Samples / Sym', type: 'number', min: 2, max: 16, step: 1, unit: 'sps', defaultValue: 6 },
      { key: 'rolloff', label: 'RRC Rolloff α', type: 'number', min: 0.1, max: 0.9, step: 0.05, defaultValue: 0.35 },
      { key: 'amp', label: 'TX Amplitude', type: 'number', min: 0.1, max: 3, step: 0.1, unit: 'V', defaultValue: 1.0 },
    ],
  },
  {
    type: 'ofdm_tx',
    name: 'OFDM Modulator',
    shortDesc: 'IFFT subcarrier mapping + Cyclic Prefix insertion',
    category: 'modulation',
    inputs: [],
    outputs: [{ id: 'out', label: 'I/Q', kind: 'output' }],
    params: [
      {
        key: 'fftN',
        label: 'IFFT Size',
        type: 'select',
        options: [
          { value: '64', label: '64-pt' },
          { value: '128', label: '128-pt' },
          { value: '256', label: '256-pt' },
        ],
        defaultValue: '128',
      },
      { key: 'occupiedRatio', label: 'Active Carriers', type: 'number', min: 20, max: 85, step: 5, unit: '%', defaultValue: 55 },
      { key: 'cpLen', label: 'Cyclic Prefix', type: 'number', min: 0, max: 32, step: 4, unit: 'smp', defaultValue: 16 },
      {
        key: 'modOrder',
        label: 'Subcarrier Mod',
        type: 'select',
        options: [
          { value: '4', label: 'QPSK' },
          { value: '16', label: '16-QAM' },
          { value: '64', label: '64-QAM' },
        ],
        defaultValue: '16',
      },
      { key: 'amp', label: 'RMS Scale', type: 'number', min: 0.1, max: 3, step: 0.1, unit: 'V', defaultValue: 1.0 },
    ],
  },

  // FILTERS
  {
    type: 'fir_lowpass',
    name: 'FIR Lowpass Filter',
    shortDesc: 'Windowed-sinc linear-phase lowpass FIR',
    category: 'filters',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'cutoff', label: 'Cutoff Freq', type: 'number', min: 100, max: 23000, step: 100, unit: 'Hz', defaultValue: 3500 },
      { key: 'taps', label: 'Filter Taps', type: 'number', min: 11, max: 151, step: 4, defaultValue: 63 },
      {
        key: 'window',
        label: 'Design Window',
        type: 'select',
        options: [
          { value: 'hamming', label: 'Hamming' },
          { value: 'blackman', label: 'Blackman' },
          { value: 'hann', label: 'Hann' },
        ],
        defaultValue: 'blackman',
      },
    ],
  },
  {
    type: 'fir_highpass',
    name: 'FIR Highpass Filter',
    shortDesc: 'Spectral-inverted windowed-sinc highpass FIR',
    category: 'filters',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'cutoff', label: 'Cutoff Freq', type: 'number', min: 100, max: 23000, step: 100, unit: 'Hz', defaultValue: 4000 },
      { key: 'taps', label: 'Filter Taps', type: 'number', min: 11, max: 151, step: 4, defaultValue: 63 },
    ],
  },
  {
    type: 'fir_bandpass',
    name: 'FIR Bandpass Filter',
    shortDesc: 'Selects passband [fLow, fHigh] and rejects out-of-band',
    category: 'filters',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'fLow', label: 'Low Cutoff', type: 'number', min: 100, max: 22000, step: 100, unit: 'Hz', defaultValue: 5000 },
      { key: 'fHigh', label: 'High Cutoff', type: 'number', min: 200, max: 23500, step: 100, unit: 'Hz', defaultValue: 11000 },
      { key: 'taps', label: 'Filter Taps', type: 'number', min: 15, max: 151, step: 4, defaultValue: 75 },
    ],
  },
  {
    type: 'fir_notch',
    name: 'FIR Notch / Bandstop',
    shortDesc: 'Attenuates narrowband interference around center freq',
    category: 'filters',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'fCenter', label: 'Center Freq', type: 'number', min: 200, max: 22000, step: 100, unit: 'Hz', defaultValue: 5500 },
      { key: 'bandwidth', label: 'Notch Width', type: 'number', min: 200, max: 6000, step: 100, unit: 'Hz', defaultValue: 1600 },
      { key: 'taps', label: 'Filter Taps', type: 'number', min: 15, max: 151, step: 4, defaultValue: 75 },
    ],
  },
  {
    type: 'rrc_filter',
    name: 'Matched RRC Filter',
    shortDesc: 'Root-Raised Cosine matched filter for ISI suppression',
    category: 'filters',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'sps', label: 'Samples / Sym', type: 'number', min: 2, max: 16, step: 1, unit: 'sps', defaultValue: 6 },
      { key: 'rolloff', label: 'Rolloff α', type: 'number', min: 0.1, max: 0.9, step: 0.05, defaultValue: 0.35 },
      { key: 'span', label: 'Symbol Span', type: 'number', min: 4, max: 12, step: 2, unit: 'sym', defaultValue: 8 },
    ],
  },
  {
    type: 'moving_avg',
    name: 'Moving Average',
    shortDesc: 'Boxcar time-domain smoothing filter',
    category: 'filters',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'length', label: 'Window M', type: 'number', min: 2, max: 64, step: 1, unit: 'smp', defaultValue: 8 },
    ],
  },

  // RF & CHANNEL
  {
    type: 'mixer_nco',
    name: 'NCO Frequency Mixer',
    shortDesc: 'Shifts carrier frequency via quadrature or real LO',
    category: 'channel',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'loFreq', label: 'LO Frequency', type: 'number', min: -20000, max: 20000, step: 100, unit: 'Hz', defaultValue: 8000 },
      {
        key: 'mode',
        label: 'Mixer Type',
        type: 'select',
        options: [
          { value: 'complex', label: 'Complex SSB exp(jωt)' },
          { value: 'real', label: 'Real DSB cos(ωt)' },
        ],
        defaultValue: 'complex',
      },
    ],
  },
  {
    type: 'awgn_channel',
    name: 'AWGN Channel',
    shortDesc: 'Adds calibrated white Gaussian noise at target SNR',
    category: 'channel',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'snrDb', label: 'Target SNR', type: 'number', min: -5, max: 60, step: 0.5, unit: 'dB', defaultValue: 22 },
    ],
  },
  {
    type: 'pa_nonlinear',
    name: 'PA Nonlinearity',
    shortDesc: 'Soft saturation & 3rd-order spectral regrowth model',
    category: 'channel',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'driveDb', label: 'Input Drive', type: 'number', min: -6, max: 18, step: 0.5, unit: 'dB', defaultValue: 7.5 },
      { key: 'satLevel', label: 'Saturation Vsat', type: 'number', min: 0.2, max: 3, step: 0.1, unit: 'V', defaultValue: 1.0 },
      { key: 'amPmDeg', label: 'AM-PM Shift', type: 'number', min: 0, max: 30, step: 1, unit: 'deg', defaultValue: 6 },
    ],
  },
  {
    type: 'phase_noise_cfo',
    name: 'Phase Noise & CFO',
    shortDesc: 'Carrier frequency offset, static phase & Wiener jitter',
    category: 'channel',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'cfoHz', label: 'Freq Offset (CFO)', type: 'number', min: -2000, max: 2000, step: 5, unit: 'Hz', defaultValue: 0 },
      { key: 'phaseDeg', label: 'Phase Rotation', type: 'number', min: -180, max: 180, step: 1, unit: 'deg', defaultValue: 12 },
      { key: 'jitterDeg', label: 'Phase Noise RMS', type: 'number', min: 0, max: 20, step: 0.5, unit: 'deg', defaultValue: 2.5 },
    ],
  },
  {
    type: 'multipath_channel',
    name: 'Multipath Fading',
    shortDesc: '2-tap dispersive channel creating spectral notches',
    category: 'channel',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'delaySamples', label: 'Echo Delay', type: 'number', min: 1, max: 40, step: 1, unit: 'smp', defaultValue: 6 },
      { key: 'echoGain', label: 'Echo Gain', type: 'number', min: 0, max: 0.95, step: 0.05, defaultValue: 0.65 },
      { key: 'echoPhase', label: 'Echo Phase', type: 'number', min: -180, max: 180, step: 15, unit: 'deg', defaultValue: 180 },
    ],
  },

  // MATH
  {
    type: 'gain_block',
    name: 'Gain / Attenuator',
    shortDesc: 'Scales signal amplitude in dB and optional inversion',
    category: 'math',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'gainDb', label: 'Gain', type: 'number', min: -40, max: 30, step: 0.5, unit: 'dB', defaultValue: 0 },
      { key: 'invert', label: 'Invert Polarity', type: 'boolean', defaultValue: false },
    ],
  },
  {
    type: 'adder_2',
    name: 'Signal Adder (A + B)',
    shortDesc: 'Weighted linear superposition of two input streams',
    category: 'math',
    inputs: [
      { id: 'a', label: 'In A', kind: 'input' },
      { id: 'b', label: 'In B', kind: 'input' },
    ],
    outputs: [{ id: 'out', label: 'Sum', kind: 'output' }],
    params: [
      { key: 'weightA', label: 'Weight A', type: 'number', min: -2, max: 2, step: 0.1, defaultValue: 1.0 },
      { key: 'weightB', label: 'Weight B', type: 'number', min: -2, max: 2, step: 0.1, defaultValue: 1.0 },
    ],
  },
  {
    type: 'multiplier_2',
    name: 'Multiplier (A × B)',
    shortDesc: 'Sample-by-sample complex product or AM modulator',
    category: 'math',
    inputs: [
      { id: 'a', label: 'In A', kind: 'input' },
      { id: 'b', label: 'In B', kind: 'input' },
    ],
    outputs: [{ id: 'out', label: 'Prod', kind: 'output' }],
    params: [
      { key: 'scale', label: 'Output Scale', type: 'number', min: 0.1, max: 5, step: 0.1, defaultValue: 1.0 },
    ],
  },
  {
    type: 'delay_block',
    name: 'Sample Delay',
    shortDesc: 'Delays discrete signal stream by N samples',
    category: 'math',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [{ id: 'out', label: 'Out', kind: 'output' }],
    params: [
      { key: 'samples', label: 'Delay', type: 'number', min: 0, max: 256, step: 1, unit: 'smp', defaultValue: 4 },
    ],
  },

  // ANALYZERS
  {
    type: 'spectrum_sink',
    name: 'Spectrum Analyzer',
    shortDesc: 'Frequency-domain FFT power spectrum sink',
    category: 'analyzers',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [],
    params: [],
  },
  {
    type: 'scope_sink',
    name: 'Time Oscilloscope',
    shortDesc: 'Time-domain I/Q amplitude waveform probe',
    category: 'analyzers',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [],
    params: [],
  },
  {
    type: 'constellation_sink',
    name: 'Constellation & EVM',
    shortDesc: 'I/Q symbol scatter plot with RMS EVM & MER readout',
    category: 'analyzers',
    inputs: [{ id: 'in', label: 'In', kind: 'input' }],
    outputs: [],
    params: [],
  },
];

export const BLOCK_MAP: Record<string, BlockDefinition> = Object.fromEntries(
  DSP_BLOCKS.map((b) => [b.type, b])
);

export function createDefaultParams(type: string): Record<string, number | string | boolean> {
  const def = BLOCK_MAP[type];
  if (!def) return {};
  const out: Record<string, number | string | boolean> = {};
  for (const p of def.params) {
    out[p.key] = p.defaultValue;
  }
  return out;
}
