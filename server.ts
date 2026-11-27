import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLOCK_MAP, DSP_BLOCKS, createDefaultParams } from './src/dsp/blocks.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

interface OpenAiConfig {
  endpointUrl: string;
  token: string;
  model: string;
}

function getOpenAiConfig(): { config?: OpenAiConfig; error?: string } {
  const rawEndpoint = process.env.AI_CHAT?.trim() || '';
  const rawToken = process.env.AI_TOKEN?.trim() || '';
  const rawModel = process.env.AI_MODEL?.trim() || '';

  if (!rawEndpoint) {
    return {
      error:
        'AI_CHAT is not configured. Set AI_CHAT (OpenAI-compatible base URL or /chat/completions endpoint) in Settings > Secrets.',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawEndpoint);
  } catch {
    return {
      error: 'AI_CHAT must be a valid http:// or https:// URL.',
    };
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return {
      error: 'AI_CHAT must use http:// or https:// protocol.',
    };
  }

  const normalizedPath = parsedUrl.pathname.replace(/\/+$/, '');
  if (!normalizedPath.endsWith('/chat/completions')) {
    parsedUrl.pathname = `${normalizedPath}/chat/completions`;
  }

  const isLocal =
    parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1';
  if (!isLocal && (!rawToken || rawToken === 'MY_AI_TOKEN')) {
    return {
      error:
        'AI_TOKEN is not configured. Set your Bearer API token in Settings > Secrets.',
    };
  }

  if (!rawModel) {
    return {
      error:
        'AI_MODEL is not configured. Set the target model name (e.g. gpt-4o-mini) in Settings > Secrets.',
    };
  }

  return {
    config: {
      endpointUrl: parsedUrl.toString(),
      token: rawToken === 'MY_AI_TOKEN' ? '' : rawToken,
      model: rawModel,
    },
  };
}

function buildCatalogPromptSpec(): string {
  return DSP_BLOCKS.map((b) => {
    const ins = b.inputs.map((p) => p.id).join(', ') || 'none';
    const outs = b.outputs.map((p) => p.id).join(', ') || 'none';
    const params =
      b.params
        .map((p) => {
          if (p.type === 'select') {
            const opts = p.options?.map((o) => o.value).join('|') ?? '';
            return `${p.key} (${opts}, default=${p.defaultValue})`;
          }
          if (p.type === 'boolean') {
            return `${p.key} (boolean, default=${p.defaultValue})`;
          }
          return `${p.key} (number ${p.min ?? ''}..${p.max ?? ''}${p.unit ? ' ' + p.unit : ''}, default=${p.defaultValue})`;
        })
        .join('; ') || 'none';
    return `- type="${b.type}" (${b.name}) | inputs:[${ins}] | outputs:[${outs}] | params:[${params}]`;
  }).join('\n');
}

const SYSTEM_INSTRUCTION = `You are the DSP Studio AI Flow Assistant, an expert Digital Signal Processing and RF systems engineer.
Your job is to help users design, modify, and understand visual DSP block-diagram chains that run inside DSP Studio.

Available DSP Block Catalog (use ONLY these exact block types, port IDs, and param keys):
${buildCatalogPromptSpec()}

You MUST respond with a single valid JSON object (no markdown fences or extra text) matching this exact structure:
{
  "reply": "Helpful engineering explanation in the user's language (Indonesian if user writes Indonesian, English if English).",
  "hasFlow": true,
  "flow": {
    "title": "Short descriptive circuit title",
    "probeAId": "id_of_primary_output_node",
    "probeBId": "id_of_optional_reference_node_or_empty_string",
    "config": {
      "sampleRate": 48000,
      "fftSize": 2048,
      "windowType": "hann",
      "twoSidedSpectrum": true
    },
    "nodes": [
      {
        "id": "n1",
        "type": "exact_block_type_from_catalog",
        "label": "Optional short label",
        "x": 70,
        "y": 130,
        "params": { "paramKey": 1000 }
      }
    ],
    "edges": [
      {
        "id": "e1",
        "fromNodeId": "n1",
        "fromPortId": "out",
        "toNodeId": "n2",
        "toPortId": "in"
      }
    ]
  }
}

Rules:
1. Set hasFlow=true and populate "flow" whenever the user asks to create, build, generate, simulate, test, or modify a DSP circuit or signal chain. For pure conceptual Q&A, set hasFlow=false and omit or set flow=null.
2. Every node MUST use an exact "type" from the catalog above.
3. Arrange nodes cleanly left-to-right starting around x=70, y=130, spacing ~280px horizontally (x=70, 350, 630, 910) and ~140px vertically for parallel branches.
4. Connect nodes using valid edges: "fromPortId" must match an output port ID ("out"), and "toPortId" must match an input port ID ("in", or "a"/"b" for 2-input blocks like adder_2 and multiplier_2). Never create feedback loops/cycles.
5. Include an analyzer sink (spectrum_sink, scope_sink, or constellation_sink) at the end of the chain when helpful.
6. Set "probeAId" to the main processed/output block ID and optionally "probeBId" to an earlier clean/reference block ID for dual-trace A vs B spectrum comparison (or "" if none).
7. Pick appropriate config: sampleRate in [24000, 48000, 96000, 192000] (ensure sampleRate > 2.2 * max frequency), fftSize in [512, 1024, 2048, 4096], windowType in ["hann", "hamming", "blackman", "rectangular"], twoSidedSpectrum=true for complex I/Q, QAM, OFDM, or SSB mixer circuits.`;

interface RawParamKV {
  key: string;
  value: string | number | boolean;
}

interface RawAiNode {
  id: string;
  type: string;
  label?: string;
  x: number;
  y: number;
  params?: Record<string, unknown> | RawParamKV[];
}

interface RawAiEdge {
  id: string;
  fromNodeId: string;
  fromPortId: string;
  toNodeId: string;
  toPortId: string;
}

interface RawAiFlow {
  title: string;
  probeAId: string;
  probeBId: string;
  config: {
    sampleRate: number;
    fftSize: number;
    windowType: string;
    twoSidedSpectrum: boolean;
  };
  nodes: RawAiNode[];
  edges: RawAiEdge[];
}

function sanitizeFlow(raw: RawAiFlow) {
  const validNodes: Array<{
    id: string;
    type: string;
    x: number;
    y: number;
    label?: string;
    params: Record<string, number | string | boolean>;
  }> = [];

  const seenIds = new Set<string>();

  for (let i = 0; i < (raw.nodes ?? []).length; i++) {
    const rn = raw.nodes[i];
    const def = BLOCK_MAP[rn.type];
    if (!def) continue;

    let id = String(rn.id || `n_${i + 1}`).trim();
    if (!id || seenIds.has(id)) id = `n_${i + 1}_${Math.random().toString(36).slice(2, 5)}`;
    seenIds.add(id);

    const params = createDefaultParams(rn.type);

    // Support both object map { key: val } and [{ key, value }] array
    const entries: Array<[string, unknown]> = Array.isArray(rn.params)
      ? rn.params.map((kv) => [kv.key, kv.value])
      : rn.params && typeof rn.params === 'object'
        ? Object.entries(rn.params)
        : [];

    for (const [k, rawVal] of entries) {
      const pDef = def.params.find((p) => p.key === k);
      if (!pDef) continue;
      if (pDef.type === 'number') {
        const num = Number(rawVal);
        if (Number.isFinite(num)) {
          const min = pDef.min ?? -Infinity;
          const max = pDef.max ?? Infinity;
          params[pDef.key] = Math.max(min, Math.min(max, num));
        }
      } else if (pDef.type === 'boolean') {
        params[pDef.key] = rawVal === true || rawVal === 'true' || rawVal === '1';
      } else if (pDef.type === 'select') {
        const strVal = String(rawVal);
        const validOpt = pDef.options?.some((o) => o.value === strVal);
        if (validOpt) {
          params[pDef.key] = strVal;
        }
      }
    }

    const x = Number.isFinite(Number(rn.x)) ? Math.round(Number(rn.x) / 10) * 10 : 70 + i * 280;
    const y = Number.isFinite(Number(rn.y)) ? Math.round(Number(rn.y) / 10) * 10 : 130;

    validNodes.push({
      id,
      type: rn.type,
      x,
      y,
      label: rn.label?.trim() ? rn.label.trim().slice(0, 40) : undefined,
      params,
    });
  }

  const nodeMap = new Map(validNodes.map((n) => [n.id, n]));
  const occupiedTargetPorts = new Set<string>();
  const validEdges: RawAiEdge[] = [];

  for (let i = 0; i < (raw.edges ?? []).length; i++) {
    const re = raw.edges[i];
    if (re.fromNodeId === re.toNodeId) continue;
    const fromNode = nodeMap.get(re.fromNodeId);
    const toNode = nodeMap.get(re.toNodeId);
    if (!fromNode || !toNode) continue;

    const fromDef = BLOCK_MAP[fromNode.type];
    const toDef = BLOCK_MAP[toNode.type];
    if (!fromDef || !toDef || fromDef.outputs.length === 0 || toDef.inputs.length === 0) continue;

    const fromPortId = fromDef.outputs.some((p) => p.id === re.fromPortId)
      ? re.fromPortId
      : fromDef.outputs[0].id;
    const toPortId = toDef.inputs.some((p) => p.id === re.toPortId)
      ? re.toPortId
      : toDef.inputs[0].id;

    const targetKey = `${toNode.id}:${toPortId}`;
    if (occupiedTargetPorts.has(targetKey)) continue;
    occupiedTargetPorts.add(targetKey);

    validEdges.push({
      id: re.id || `edge_${i + 1}`,
      fromNodeId: fromNode.id,
      fromPortId,
      toNodeId: toNode.id,
      toPortId,
    });
  }

  const allowedFs = [24000, 48000, 96000, 192000];
  const rawFs = Number(raw.config?.sampleRate ?? 48000);
  const sampleRate = allowedFs.reduce((best, curr) =>
    Math.abs(curr - rawFs) < Math.abs(best - rawFs) ? curr : best
  );

  const allowedFft = [512, 1024, 2048, 4096];
  const rawFft = Number(raw.config?.fftSize ?? 2048);
  const fftSize = allowedFft.reduce((best, curr) =>
    Math.abs(curr - rawFft) < Math.abs(best - rawFft) ? curr : best
  );

  const allowedWin = ['hann', 'hamming', 'blackman', 'rectangular'];
  const windowType = allowedWin.includes(raw.config?.windowType)
    ? raw.config.windowType
    : 'hann';

  const probeAId = nodeMap.has(raw.probeAId)
    ? raw.probeAId
    : validNodes[validNodes.length - 1]?.id ?? '';
  const probeBId =
    raw.probeBId && nodeMap.has(raw.probeBId) && raw.probeBId !== probeAId
      ? raw.probeBId
      : null;

  return {
    title: String(raw.title || 'Generated DSP Flow').slice(0, 80),
    probeAId,
    probeBId,
    config: {
      sampleRate,
      fftSize,
      windowType,
      twoSidedSpectrum: Boolean(raw.config?.twoSidedSpectrum),
    },
    nodes: validNodes,
    edges: validEdges,
  };
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) return fenceMatch[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

async function callOpenAiCompatible(
  cfg: OpenAiConfig,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  useJsonFormat: boolean
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (cfg.token) {
      headers.Authorization = `Bearer ${cfg.token}`;
    }

    const body: Record<string, unknown> = {
      model: cfg.model,
      messages,
      temperature: 0.2,
    };
    if (useJsonFormat) {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetch(cfg.endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.post('/api/dsp-chat', async (req, res) => {
    try {
      const { config: aiCfg, error: cfgError } = getOpenAiConfig();
      if (!aiCfg) {
        return res.status(500).json({ error: cfgError });
      }

      const { messages, currentGraph } = req.body ?? {};
      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'Invalid request: messages array is required.' });
      }

      const sanitizedMessages = messages
        .slice(-12)
        .filter(
          (m: unknown): m is { role: 'user' | 'assistant'; text: string } =>
            Boolean(
              m &&
                typeof m === 'object' &&
                ((m as { role?: unknown }).role === 'user' ||
                  (m as { role?: unknown }).role === 'assistant') &&
                typeof (m as { text?: unknown }).text === 'string' &&
                (m as { text: string }).text.trim().length > 0
            )
        )
        .map((m) => ({
          role: m.role,
          content: m.text.slice(0, 3000),
        }));

      if (sanitizedMessages.length === 0) {
        return res.status(400).json({ error: 'At least one non-empty message is required.' });
      }

      if (currentGraph && typeof currentGraph === 'object') {
        const last = sanitizedMessages[sanitizedMessages.length - 1];
        if (last.role === 'user') {
          const ctxSummary = JSON.stringify(currentGraph).slice(0, 4000);
          last.content += `\n\n[Current Canvas Graph Context]: ${ctxSummary}`;
        }
      }

      const fullMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
        { role: 'system', content: SYSTEM_INSTRUCTION },
        ...sanitizedMessages,
      ];

      let upstream = await callOpenAiCompatible(aiCfg, fullMessages, true);
      if (upstream.status === 400) {
        // Fallback once without response_format in case provider does not support json_object
        const errPreview = await upstream.text();
        if (errPreview.toLowerCase().includes('response_format')) {
          upstream = await callOpenAiCompatible(aiCfg, fullMessages, false);
        } else {
          return res.status(400).json({
            error: `AI provider rejected the request (${upstream.status}): ${errPreview.slice(0, 240)}`,
          });
        }
      }

      if (!upstream.ok) {
        const errBody = await upstream.text();
        if (upstream.status === 401 || upstream.status === 403) {
          return res.status(upstream.status).json({
            error: 'Authentication failed. Please check AI_TOKEN in Settings > Secrets.',
          });
        }
        if (upstream.status === 429) {
          return res.status(429).json({
            error: 'Rate limit or quota reached on AI endpoint. Please try again shortly.',
          });
        }
        return res.status(502).json({
          error: `AI endpoint error (${upstream.status}): ${errBody.slice(0, 240)}`,
        });
      }

      const payload = (await upstream.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = (payload.choices?.[0]?.message?.content ?? '').trim();
      if (!rawContent) {
        return res.status(502).json({ error: 'Empty response received from AI model.' });
      }

      try {
        const parsed = JSON.parse(extractJsonText(rawContent)) as {
          reply?: string;
          hasFlow?: boolean;
          flow?: RawAiFlow | null;
        };

        const flow =
          parsed.hasFlow &&
          parsed.flow &&
          Array.isArray(parsed.flow.nodes) &&
          parsed.flow.nodes.length > 0
            ? sanitizeFlow(parsed.flow)
            : null;

        return res.json({
          reply: String(parsed.reply || 'Signal chain generated.'),
          flow: flow && flow.nodes.length > 0 ? flow : null,
        });
      } catch {
        // Model returned conversational text without JSON
        return res.json({
          reply: rawContent,
          flow: null,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unexpected server error';
      console.error('[/api/dsp-chat] Error:', msg);
      return res.status(500).json({ error: `AI generation failed: ${msg}` });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DSP Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
