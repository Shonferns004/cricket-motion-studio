import type { AiVisionProvider, EntityPalette, ReferenceImageRecord, ReconstructionRegion, ReconstructionStyle, ThemeFonts, VisionInsight } from '../src/domain/types';
import { normalizeHex } from '../src/domain/reconstruction';

export interface ProviderStatus {
  available: AiVisionProvider[];
  preferred: AiVisionProvider | 'none';
  mode: 'ai' | 'local';
  detail: string;
  freeOptions: Array<{ id: 'ollama' | 'gemini'; label: string; detail: string }>;
}

const PROVIDER_LABELS: Record<AiVisionProvider, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Google Gemini',
  ollama: 'Ollama local',
  opencode: 'OpenCode Go',
};

export function providerStatus(): ProviderStatus {
  const available: AiVisionProvider[] = [];
  if (process.env.OPENAI_API_KEY) available.push('openai');
  if (process.env.ANTHROPIC_API_KEY) available.push('anthropic');
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) available.push('gemini');
  if (process.env.OLLAMA_VISION_MODEL) available.push('ollama');
  if (process.env.OPENCODE_API_KEY) available.push('opencode');
  const requested = process.env.RECONSTRUCTION_PROVIDER as AiVisionProvider | undefined;
  const preferred = requested && available.includes(requested) ? requested : available[0] ?? 'none';
  return {
    available,
    preferred,
    mode: available.length ? 'ai' : 'local',
    detail: available.length
      ? `${available.map((provider) => PROVIDER_LABELS[provider]).join(' + ')} vision configured. API keys stay on the server; Ollama runs locally.`
      : 'No vision provider configured. The generator is using deterministic local analysis. Ollama runs locally with no key; Gemini has a free API tier.',
    freeOptions: [
      {
        id: 'ollama',
        label: 'Ollama · local & free',
        detail: 'Install Ollama, pull a vision model (for example qwen2.5vl:7b or llama3.2-vision), then set OLLAMA_VISION_MODEL. No API key, no image leaves this machine.',
      },
      {
        id: 'gemini',
        label: 'Google Gemini · free API tier',
        detail: 'Create a free Google AI Studio key and set GEMINI_API_KEY. Rate limits and data terms apply to the free tier.',
      },
    ],
  };
}

export interface ProviderResult {
  insight: VisionInsight | null;
  provider: AiVisionProvider | 'heuristic';
  degraded: boolean;
  warning?: string;
}

const SAFE_FONTS = new Set(['Anton', 'Barlow Condensed', 'Barlow', 'Bebas Neue', 'Chakra Petch', 'Cinzel', 'Orbitron', 'Sora']);

const VISION_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    themeName: { type: 'string' },
    tagline: { type: 'string' },
    description: { type: 'string' },
    palette: {
      type: 'object',
      additionalProperties: false,
      properties: {
        bg: { type: 'string' },
        bgAlt: { type: 'string' },
        ink: { type: 'string' },
        muted: { type: 'string' },
        accent: { type: 'string' },
        accent2: { type: 'string' },
        line: { type: 'string' },
        glow: { type: 'string' },
      },
      required: ['bg', 'bgAlt', 'ink', 'muted', 'accent', 'accent2', 'line', 'glow'],
    },
    fonts: {
      type: 'object',
      additionalProperties: false,
      properties: { display: { type: 'string' }, body: { type: 'string' }, numeric: { type: 'string' } },
    },
    style: {
      type: 'object',
      additionalProperties: false,
      properties: {
        background: { type: 'string', enum: ['dark', 'light', 'transparent'] },
        cornerStyle: { type: 'string', enum: ['sharp', 'soft', 'pill'] },
        density: { type: 'string', enum: ['compact', 'balanced', 'spacious'] },
        alignment: { type: 'string', enum: ['left', 'center', 'right'] },
        typography: { type: 'string', enum: ['condensed', 'geometric', 'editorial', 'technical', 'stencil'] },
        hasGradient: { type: 'boolean' },
        hasPhoto: { type: 'boolean' },
        accentBars: { type: 'number' },
      },
      required: ['background', 'cornerStyle', 'density', 'alignment', 'typography', 'hasGradient', 'hasPhoto', 'accentBars'],
    },
    regions: {
      type: 'array',
      maxItems: 24,
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          type: { type: 'string', enum: ['background', 'panel', 'section', 'text', 'image', 'accent', 'line', 'icon'] },
          x: { type: 'number' },
          y: { type: 'number' },
          w: { type: 'number' },
          h: { type: 'number' },
          color: { type: 'string' },
          confidence: { type: 'number' },
          inferred: { type: 'boolean' },
        },
        required: ['id', 'name', 'type', 'x', 'y', 'w', 'h', 'confidence', 'inferred'],
      },
    },
    components: { type: 'array', maxItems: 24, items: { type: 'string' } },
    animationNotes: { type: 'string' },
    inferred: { type: 'array', maxItems: 20, items: { type: 'string' } },
    notes: { type: 'array', maxItems: 20, items: { type: 'string' } },
    confidence: { type: 'number' },
  },
  required: ['themeName', 'palette', 'style', 'regions', 'confidence'],
};
const STYLE_ENUMS = {
  background: new Set(['dark', 'light', 'transparent']),
  cornerStyle: new Set(['sharp', 'soft', 'pill']),
  density: new Set(['compact', 'balanced', 'spacious']),
  alignment: new Set(['left', 'center', 'right']),
  typography: new Set(['condensed', 'geometric', 'editorial', 'technical', 'stencil']),
};
const REGION_TYPES = new Set(['background', 'panel', 'section', 'text', 'image', 'accent', 'line', 'icon']);

export async function analyzeWithProvider(reference: ReferenceImageRecord, clientPalette: EntityPalette): Promise<ProviderResult> {
  const status = providerStatus();
  if (status.mode === 'local' || status.preferred === 'none') {
    return {
      insight: null,
      provider: 'heuristic',
      degraded: false,
      warning: 'Vision provider is not configured. Local analysis was kept; palette, regions and layers can be corrected manually.',
    };
  }
  try {
    const raw =
      status.preferred === 'openai'
        ? await callOpenAI(reference, clientPalette)
        : status.preferred === 'anthropic'
          ? await callAnthropic(reference, clientPalette)
          : status.preferred === 'gemini'
            ? await callGemini(reference, clientPalette)
            : status.preferred === 'ollama'
              ? await callOllama(reference, clientPalette)
              : await callOpenCode(reference, clientPalette);
    const insight = normalizeInsight(raw, status.preferred);
    return { insight, provider: status.preferred, degraded: false };
  } catch (error) {
    return {
      insight: null,
      provider: 'heuristic',
      degraded: true,
      warning: `Vision provider failed (${sanitizeError(error)}). The local reconstruction plan is still available and fully editable.`,
    };
  }
}

function prompt(reference: ReferenceImageRecord, palette: EntityPalette): string {
  return `You are a senior cricket broadcast graphics designer and computer-vision analyst.
Analyse the supplied reference image and return only a JSON object that can guide an editable SVG/HTML reconstruction.

Reference: ${reference.name}
Assigned graphic type: ${reference.kind}
Source dimensions: ${reference.width}x${reference.height}
Local colour sample: ${JSON.stringify(palette)}

Return this exact shape:
{
  "themeName": "short product name (not a copy of a broadcaster brand)",
  "tagline": "one line",
  "description": "what the identity looks like",
  "palette": { "bg": "#rrggbb", "bgAlt": "#rrggbb", "ink": "#rrggbb", "muted": "#rrggbb", "accent": "#rrggbb", "accent2": "#rrggbb", "line": "#rrggbb", "glow": "#rrggbb" },
  "fonts": { "display": "one of Anton, Barlow Condensed, Barlow, Bebas Neue, Chakra Petch, Cinzel, Orbitron, Sora", "body": "...", "numeric": "..." },
  "style": { "background": "dark|light|transparent", "cornerStyle": "sharp|soft|pill", "density": "compact|balanced|spacious", "alignment": "left|center|right", "typography": "condensed|geometric|editorial|technical|stencil", "hasGradient": true, "hasPhoto": false, "accentBars": 1 },
  "regions": [
    { "id": "region-1", "name": "Primary panel", "type": "background|panel|section|text|image|accent|line|icon", "x": 0.0, "y": 0.0, "w": 1.0, "h": 1.0, "color": "#rrggbb", "confidence": 0.8, "inferred": true }
  ],
  "components": ["Panel", "Team section", "Score"],
  "animationNotes": "how the composition should enter and exit",
  "inferred": ["properties that are approximations"],
  "notes": ["short analysis notes"],
  "confidence": 0.0
}

Rules:
- Coordinates must be normalised 0..1 to the full reference frame.
- Identify the real panel bounds, accent bars, team blocks, portrait/logo regions and text bands.
- Do not claim exact text content that is not legible. The studio binds live cricket data.
- Do not invent official team marks or broadcast brands.
- Prefer a small palette with real sampled colours.
- JSON only, no markdown fences.`;
}

async function callOpenAI(reference: ReferenceImageRecord, palette: EntityPalette): Promise<unknown> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OPENAI_API_KEY is missing');
  const model = process.env.OPENAI_VISION_MODEL || 'gpt-4o-mini';
  const response = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 2600,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'You return production-ready structured design analysis as strict JSON. Never include markdown.' },
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt(reference, palette) },
            { type: 'image_url', image_url: { url: reference.dataUrl, detail: 'high' } },
          ],
        },
      ],
    }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`OpenAI ${response.status}${text ? `: ${text.slice(0, 180)}` : ''}`);
  }
  const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = json.choices?.[0]?.message?.content;
  if (!content) throw new Error('OpenAI returned no content');
  return JSON.parse(content);
}

async function callAnthropic(reference: ReferenceImageRecord, palette: EntityPalette): Promise<unknown> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is missing');
  const model = process.env.ANTHROPIC_VISION_MODEL || 'claude-3-5-sonnet-latest';
  const mediaType = reference.mime || 'image/webp';
  const payload = reference.dataUrl.slice(reference.dataUrl.indexOf(',') + 1);
  const response = await fetchWithTimeout('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 2600,
      temperature: 0.2,
      system: 'You return production-ready structured design analysis as strict JSON. Never include markdown.',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: payload } },
            { type: 'text', text: prompt(reference, palette) },
          ],
        },
      ],
    }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Anthropic ${response.status}${text ? `: ${text.slice(0, 180)}` : ''}`);
  }
  const json = (await response.json()) as { content?: Array<{ type: string; text?: string }> };
  const content = json.content?.find((entry) => entry.type === 'text')?.text;
  if (!content) throw new Error('Anthropic returned no content');
  return JSON.parse(content.replace(/^```json\s*/i, '').replace(/```\s*$/i, ''));
}

async function callGemini(reference: ReferenceImageRecord, palette: EntityPalette): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is missing');
  const model = process.env.GEMINI_VISION_MODEL || 'gemini-3.5-flash-lite';
  const payload = reference.dataUrl.slice(reference.dataUrl.indexOf(',') + 1);
  const analysisPrompt = prompt(reference, palette);

  // Current Gemini REST surface (2026): /v1beta/interactions. We fall back to
  // the long-lived generateContent endpoint so older Google projects still work.
  let lastError = 'Gemini returned no content';
  try {
    const response = await fetchWithTimeout('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        model,
        input: [
          { type: 'text', text: analysisPrompt },
          { type: 'image', data: payload, mime_type: reference.mime || 'image/webp' },
        ],
        generation_config: { temperature: 0.2 },
      }),
    }, 90_000);
    if (response.ok) {
      const json = await response.json();
      const content = geminiText(json);
      if (content) return parseJsonContent(content);
      lastError = 'Gemini Interactions returned no text';
    } else {
      const text = await response.text().catch(() => '');
      lastError = `Gemini interactions ${response.status}${text ? `: ${text.slice(0, 180)}` : ''}`;
    }
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
  }

  const response = await fetchWithTimeout(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: 'You return production-ready structured design analysis as strict JSON. Never include markdown.' }],
      },
      contents: [
        {
          role: 'user',
          parts: [
            { text: analysisPrompt },
            { inlineData: { mimeType: reference.mime || 'image/webp', data: payload } },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 2600,
        responseMimeType: 'application/json',
      },
    }),
  }, 90_000);
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`${lastError}; Gemini generateContent ${response.status}${text ? `: ${text.slice(0, 180)}` : ''}`);
  }
  const json = await response.json();
  const content = geminiText(json);
  if (!content) throw new Error(`${lastError}; Gemini generateContent returned no content`);
  return parseJsonContent(content);
}

function geminiText(json: unknown): string | null {
  if (!json || typeof json !== 'object') return null;
  const source = json as Record<string, unknown>;
  if (typeof source.output_text === 'string' && source.output_text.trim()) return source.output_text;
  if (typeof source.outputText === 'string' && source.outputText.trim()) return source.outputText;
  if (Array.isArray(source.outputs)) {
    const text = source.outputs
      .map((entry) => (entry && typeof entry === 'object' ? (entry as Record<string, unknown>).text : null))
      .filter((entry): entry is string => typeof entry === 'string')
      .join('');
    if (text.trim()) return text;
  }
  const candidates = source.candidates;
  if (Array.isArray(candidates)) {
    const text = candidates
      .flatMap((candidate) => {
        if (!candidate || typeof candidate !== 'object') return [];
        const content = (candidate as Record<string, unknown>).content;
        if (!content || typeof content !== 'object') return [];
        const parts = (content as Record<string, unknown>).parts;
        return Array.isArray(parts)
          ? parts.map((part) => (part && typeof part === 'object' ? (part as Record<string, unknown>).text : null))
          : [];
      })
      .filter((entry): entry is string => typeof entry === 'string')
      .join('');
    if (text.trim()) return text;
  }
  return null;
}

function parseJsonContent(content: string): unknown {
  let text = content
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first >= 0 && last > first) text = text.slice(first, last + 1);
  try {
    return JSON.parse(text);
  } catch {
    // OpenAI-compatible reasoning models occasionally emit a trailing comma or
    // a stray control character even in JSON mode. Repair the common cases so a
    // valid structured plan is not discarded.
    const repaired = text
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/,\s*([}\]])/g, '$1')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
      .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":');
    return JSON.parse(repaired);
  }
}

async function callOllama(reference: ReferenceImageRecord, palette: EntityPalette): Promise<unknown> {
  const model = process.env.OLLAMA_VISION_MODEL;
  if (!model) throw new Error('OLLAMA_VISION_MODEL is missing');
  const base = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const payload = reference.dataUrl.slice(reference.dataUrl.indexOf(',') + 1);
  const response = await fetchWithTimeout(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      format: 'json',
      options: { temperature: 0.2 },
      messages: [{ role: 'user', content: prompt(reference, palette), images: [payload] }],
    }),
  }, 120_000);
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Ollama ${response.status}${text ? `: ${text.slice(0, 180)}` : ''}`);
  }
  const json = (await response.json()) as { message?: { content?: string } };
  const content = json.message?.content;
  if (!content) throw new Error('Ollama returned no content');
  return JSON.parse(content.replace(/^```json\s*/i, '').replace(/```\s*$/i, ''));
}

async function callOpenCode(reference: ReferenceImageRecord, palette: EntityPalette): Promise<unknown> {
  const apiKey = process.env.OPENCODE_API_KEY;
  if (!apiKey) throw new Error('OPENCODE_API_KEY is missing');
  const base = (process.env.OPENCODE_BASE_URL || 'https://opencode.ai/inference/go/openai/v1').replace(/\/+$/, '');
  const model = process.env.OPENCODE_VISION_MODEL || 'deepseek-v4.1-flash';
  const response = await fetchWithTimeout(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'x-opencode-session': `cricket-motion-studio-${reference.id}`,
      'User-Agent': 'CricketMotionStudio/1.0',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 8000,
      reasoning_effort: 'low',
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'cricket_reconstruction', strict: false, schema: VISION_JSON_SCHEMA },
      },
      messages: [
        { role: 'system', content: 'You return production-ready structured design analysis as strict JSON. Never include markdown. Keep region labels and notes concise.' },
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt(reference, palette) },
            { type: 'image_url', image_url: { url: reference.dataUrl, detail: 'high' } },
          ],
        },
      ],
    }),
  }, 90_000);
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`OpenCode Go ${response.status}${text ? `: ${text.slice(0, 180)}` : ''}`);
  }
  const json = (await response.json()) as {
    choices?: Array<{
      finish_reason?: string;
      message?: { content?: string | Array<{ text?: string }>; reasoning_content?: string; reasoning?: string };
    }>;
  };
  const choice = json.choices?.[0];
  const message = choice?.message;
  let content = Array.isArray(message?.content)
    ? message.content.map((part) => part?.text ?? '').join('')
    : message?.content;
  if (!content) content = message?.reasoning_content || message?.reasoning || '';
  if (!content) {
    throw new Error(`OpenCode Go returned no content (finish=${choice?.finish_reason ?? 'unknown'}, content=${typeof message?.content}, reasoning=${(message?.reasoning_content || message?.reasoning || '').length})`);
  }
  return parseJsonContent(content);
}

async function fetchWithTimeout(url: string, init: RequestInit, timeout = 45_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function normalizeInsight(raw: unknown, provider: AiVisionProvider): VisionInsight {
  if (!raw || typeof raw !== 'object') throw new Error('Provider returned no object');
  const source = raw as Record<string, unknown>;
  const paletteSource = (source.palette ?? {}) as Record<string, unknown>;
  const palette: Partial<EntityPalette> = {};
  (['bg', 'bgAlt', 'ink', 'muted', 'accent', 'accent2', 'line', 'glow'] as const).forEach((role) => {
    if (typeof paletteSource[role] === 'string') palette[role] = normalizeHex(String(paletteSource[role]), '#000000');
  });
  const fontsSource = (source.fonts ?? {}) as Record<string, unknown>;
  const fonts: Partial<ThemeFonts> = {};
  (['display', 'body', 'numeric'] as const).forEach((role) => {
    const value = fontsSource[role];
    if (typeof value === 'string' && SAFE_FONTS.has(value)) fonts[role] = value;
  });
  const styleSource = (source.style ?? {}) as Record<string, unknown>;
  const style: Partial<ReconstructionStyle> = {};
  (['background', 'cornerStyle', 'density', 'alignment', 'typography'] as const).forEach((role) => {
    const value = styleSource[role];
    if (typeof value === 'string' && STYLE_ENUMS[role].has(value)) (style as Record<string, unknown>)[role] = value;
  });
  if (typeof styleSource.hasGradient === 'boolean') style.hasGradient = styleSource.hasGradient;
  if (typeof styleSource.hasPhoto === 'boolean') style.hasPhoto = styleSource.hasPhoto;
  if (typeof styleSource.accentBars === 'number') style.accentBars = Math.max(0, Math.min(4, Math.round(styleSource.accentBars)));

  const regions: ReconstructionRegion[] = Array.isArray(source.regions)
    ? source.regions
        .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
        .slice(0, 40)
        .map((entry, index) => ({
          id: typeof entry.id === 'string' ? entry.id.slice(0, 48) : `vision-region-${index + 1}`,
          name: typeof entry.name === 'string' ? entry.name.slice(0, 80) : `Region ${index + 1}`,
          type: typeof entry.type === 'string' && REGION_TYPES.has(entry.type) ? (entry.type as ReconstructionRegion['type']) : 'section',
          x: clampNumber(entry.x, 0, 1, 0),
          y: clampNumber(entry.y, 0, 1, 0),
          w: clampNumber(entry.w, 0.01, 1, 0.2),
          h: clampNumber(entry.h, 0.01, 1, 0.1),
          color: typeof entry.color === 'string' ? normalizeHex(entry.color, '#808080') : undefined,
          confidence: clampNumber(entry.confidence, 0, 1, 0.65),
          inferred: entry.inferred !== false,
        }))
    : [];

  const strings = (value: unknown, max = 14): string[] =>
    Array.isArray(value)
      ? value
          .filter((entry): entry is string => typeof entry === 'string')
          .map((entry) => entry.slice(0, 220))
          .slice(0, max)
      : [];

  return {
    provider,
    palette,
    fonts,
    style,
    regions,
    components: strings(source.components, 24),
    themeName: typeof source.themeName === 'string' ? source.themeName.slice(0, 64) : undefined,
    tagline: typeof source.tagline === 'string' ? source.tagline.slice(0, 120) : undefined,
    description: typeof source.description === 'string' ? source.description.slice(0, 600) : undefined,
    animationNotes: typeof source.animationNotes === 'string' ? source.animationNotes.slice(0, 500) : undefined,
    inferred: strings(source.inferred),
    notes: strings(source.notes),
    confidence: clampNumber(source.confidence, 0, 1, 0.82),
  };
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function sanitizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Unknown provider error';
  return message.replace(/sk-[a-zA-Z0-9_-]+/g, '[redacted]').slice(0, 220);
}
