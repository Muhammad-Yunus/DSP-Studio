<div align="center">

<h1>DSP Studio</h1>

<p><strong>Visual flow-node Digital Signal Processing &amp; RF simulation workbench with real-time FFT frequency-domain spectrum, zoomable time-domain oscilloscope, and I/Q constellation diagnostics.</strong></p>

<p align="center">
  <a href="https://react.dev/"><img src="docs/badges/react.svg" alt="React 19.0" height="22" /></a>
  <a href="https://www.typescriptlang.org/"><img src="docs/badges/typescript.svg" alt="TypeScript 7.0" height="22" /></a>
  <a href="https://vite.dev/"><img src="docs/badges/vite.svg" alt="Vite 8.3" height="22" /></a>
  <a href="https://tailwindcss.com/"><img src="docs/badges/tailwind.svg" alt="Tailwind CSS v4" height="22" /></a>
  <a href="#apps-system-architecture"><img src="docs/badges/dsp-catalog.svg" alt="DSP Catalog 25 Blocks" height="22" /></a>
  <a href="#apps-system-architecture"><img src="docs/badges/fft.svg" alt="FFT Radix-2 Cooley-Tukey" height="22" /></a>
</p>

</div>

---

## Visual Overview

<p>
  <img src="docs/workbench-overview.png" alt="DSP Studio Visual Workbench with Flow Graph, AI Flow Assistant, Dual-Trace FFT Spectrum, Zoomable Waveform, and Constellation" width="100%" />
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/signal-presets.png" alt="Engineering Signal Presets Modal" width="100%" />
      <br />
      <sub><strong>Built-in Signal Presets</strong> — Ready-to-run OFDM, 16-QAM, FIR Filter, Multipath, and Digital I/Q Mixer chains</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/block-reference-iq-mixer.png" alt="DSP Block Reference and Digital I/Q Signal Mixer Schematic" width="100%" />
      <br />
      <sub><strong>Block Reference &amp; I/Q Mixer Schematic</strong> — Quadrature complex multiplier &amp; SSB frequency shift reference</sub>
    </td>
  </tr>
</table>

---

## Project Structure

```text
dsp-studio/
├── docs/                                # Documentation screenshots & visual assets
│   ├── badges/                          # Local SVG shield badges for README
│   ├── workbench-overview.png           # Main workbench (canvas + multi-domain analyzer)
│   ├── signal-presets.png               # Presets browser modal
│   └── block-reference-iq-mixer.png     # Block reference & digital I/Q mixer diagram
├── src/
│   ├── components/
│   │   ├── AiChatDrawer.tsx             # Conversational AI Flow Assistant drawer
│   │   ├── BlockCatalog.tsx             # Searchable 25-block DSP/RF library sidebar
│   │   ├── BlockInspector.tsx           # Parameter sliders, numeric inputs & node telemetry
│   │   ├── FlowCanvas.tsx               # Pan/zoom node graph editor & Bezier wire router
│   │   ├── SignalAnalyzer.tsx           # Multi-domain FFT Spectrum, Zoomable Waveform & EVM
│   │   └── WorkspaceModals.tsx          # Presets, Block Reference (I/Q Mixer) & JSON I/O
│   ├── dsp/
│   │   ├── types.ts                     # SignalBuffer, FlowNode, FlowEdge & telemetry types
│   │   ├── blocks.ts                    # Block catalog definitions, ports & parameter schemas
│   │   ├── fft.ts                       # Radix-2 Cooley-Tukey FFT, windows & 99% OBW math
│   │   ├── engine.ts                    # DAG topological solver & block DSP kernels
│   │   └── presets.ts                   # 6 curated RF & DSP simulation circuits
│   ├── App.tsx                          # Workbench shell, global calibration & live sweep loop
│   ├── index.css                        # Tailwind CSS v4 config, grid surface & animations
│   └── main.tsx                         # React DOM root mount
├── server.ts                            # Express server (Vite middleware in dev + /api/dsp-chat proxy)
├── .env.example                         # AI_CHAT, AI_TOKEN, AI_MODEL & APP_URL templates
├── index.html                           # Document metadata & typography (Plus Jakarta Sans / IBM Plex Mono)
├── package.json                         # Scripts and dependencies
├── tsconfig.json                        # TypeScript compiler configuration
└── vite.config.ts                       # Vite bundler & Tailwind plugin setup
```

---

## Apps System Architecture

DSP Studio runs a deterministic, zero-backend client-side DSP pipeline modeled around unified complex baseband buffers (`I + jQ`):

```mermaid
flowchart LR
  subgraph UI["Workbench UI Layer"]
    CAT["BlockCatalog<br/>(25 DSP/RF Blocks)"]
    CANVAS["FlowCanvas<br/>(DAG Node & Wire Editor)"]
    INSP["BlockInspector<br/>(Live Parameter Tuning)"]
  end

  subgraph ENGINE["DSP Simulation Engine (src/dsp/)"]
    TOPO["Kahn Topological Sort<br/>& Cycle Detector"]
    KERNELS["Block DSP Kernels<br/>(QAM/OFDM, FIR, NCO, PA, AWGN)"]
    FFT["Radix-2 FFT & Windowing<br/>(Hann / Hamming / Blackman / Rect)"]
    EVM["Constellation & EVM<br/>(RRC/OFDM Demod + MER)"]
  end

  subgraph DOCK["Multi-Domain Analyzer Dock"]
    SPEC["Spectrum Analyzer<br/>(Dual-Trace A/B, dB, Peak & OBW)"]
    WAVE["Waveform Oscilloscope<br/>(Cursor Zoom, Pan & Scrubber)"]
    CONST["Constellation / EVM<br/>(I/Q Scatter & Target Grid)"]
  end

  CAT -- "Drag / Click Add" --> CANVAS
  CANVAS -- "Nodes & Edges" --> TOPO
  INSP -- "Param Updates" --> TOPO
  TOPO --> KERNELS
  KERNELS -- "SignalBuffer (I, Q, Fs)" --> FFT
  KERNELS -- "Symbol Metadata" --> EVM
  FFT --> SPEC
  KERNELS --> WAVE
  EVM --> CONST
```

### Core Subsystems

1. **Visual Flow Graph Editor (`FlowCanvas.tsx`)**
   - Supports drag-and-drop block placement, click-to-connect and drag-to-connect Bezier signal routing, canvas panning/zooming, and inline **Trace A / Trace B** probing directly on each block header.
2. **Topological DSP Engine (`engine.ts`)**
   - Orders the directed graph using Kahn's algorithm (rejecting feedback loops cleanly) and executes each node using seeded deterministic PRNG streams (`mulberry32`) so measurements remain reproducible or animate continuously in **Live Sweep** mode.
   - **Supported Block Families**:
     - *Sources*: Sine / Complex Tone, Multi-Tone Sum, Linear Chirp, Square / Pulse Wave, White Noise.
     - *Modulation*: BPSK / QPSK / 16-QAM / 64-QAM Transmitter (RRC pulse shaped), OFDM Modulator (64/128/256-pt IFFT + Cyclic Prefix).
     - *Filters*: Windowed-sinc FIR Lowpass, Highpass, Bandpass, Notch / Bandstop, Matched RRC Filter, Moving Average.
     - *RF & Channel*: NCO Digital I/Q Frequency Mixer (Complex SSB & Real DSB), AWGN Channel, PA Nonlinearity (AM-AM / AM-PM spectral regrowth), Phase Noise & CFO, Multipath Fading Channel.
     - *Math & Sinks*: Gain / Attenuator, Signal Adder (`A + B`), Multiplier (`A × B`), Sample Delay, Spectrum / Scope / Constellation Sinks.
3. **Frequency & Constellation Pipeline (`fft.ts`, `engine.ts`)**
   - In-place Radix-2 Cooley-Tukey FFT (`512` to `4096` points) with coherent window gain compensation, `fftshift` two-sided (`±Fs/2`) or folded single-sided (`0..Fs/2`) scaling, noise floor estimation, and 99% occupied bandwidth (OBW).
   - Automatic symbol timing / coherent OFDM subcarrier demodulation for normalized **RMS EVM (%)** and **MER (dB)** calculation.
4. **Multi-Domain Signal Analyzer (`SignalAnalyzer.tsx`)**
   - Synchronized split or expanded single-domain inspection featuring dual-trace **A vs B** comparison, interactive crosshair frequency/amplitude readouts, and mouse-wheel cursor-anchored **zoom in / zoom out** (`1×` to sample-level) with horizontal drag-panning and a time scrubber bar.

---

## Tech Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **UI Framework** | React `19.0.1` | Component state, interactive node editor, analyzer dock |
| **Language** | TypeScript `7.0.2` | Strict typing for DSP buffers, graph nodes, and FFT pipeline |
| **Build Tool** | Vite `8.3.0` | Fast development server and optimized static bundle output |
| **Styling** | Tailwind CSS `v4` (`@tailwindcss/vite`) | Precision engineering layout, hairline borders, tabular typography |
| **Icons** | Lucide React `0.546.0` | Functional affordance iconography across catalog and controls |
| **DSP & Graphics** | Custom TypeScript + SVG | Pure browser Radix-2 FFT, FIR convolution, and interactive charts |

---

## How to Build

### Prerequisites

- **Node.js** `>= 20.x`
- **npm** `>= 10.x`

### Local Development & Production Build

```bash
# 1. Install dependencies
npm install

# 2. Start the development server (runs on http://localhost:3000)
npm run dev

# 3. Type-check and lint TypeScript
npm run lint

# 4. Build optimized production bundle into dist/
npm run build

# 5. Preview the production build locally
npm run preview
```

---

## How to Deploy

`npm run build` outputs a self-contained static web application in `dist/` with no runtime server dependency required for DSP simulation.

### Option 1: Full-Stack Node.js Hosting (Recommended for AI Flow Chat)

Run the Express server (`server.ts`) which serves the compiled `dist/` frontend and handles `POST /api/dsp-chat` against any OpenAI-compatible provider:

```bash
npm run build
NODE_ENV=production AI_CHAT="https://api.openai.com/v1" AI_TOKEN="your-token" AI_MODEL="gpt-4o-mini" npm start
```

### Option 2: Static Hosting (Client-Only DSP Workbench)

If deploying without the AI Flow Chat backend, serve `dist/` directly via Vercel, Netlify, Cloudflare Pages, or Nginx:

```nginx
server {
  listen 80;
  root /var/www/dsp-studio/dist;
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

### Repository Hygiene Note

`public/assets/aistudio/` is excluded in `.gitignore`. If those files were previously tracked in an existing Git remote, untrack them without deleting local files using:

```bash
git rm -r --cached public/assets/aistudio
git commit -m "chore: stop tracking local aistudio upload assets"
```
