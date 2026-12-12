import { AI_RETRY_CONFIG, classifyAiError } from '../config/geminiConfig';
import { deepNormalizeNFC, normalizeBanglaNFC } from '../utils/unicodeUtils';

export type AiProviderId = 'gemini' | 'openai' | 'anthropic';

export interface ByokAiConfig {
  provider: AiProviderId;
  model: string;
  apiKey: string;
  verifiedAt?: string;
}

export interface AiProviderPreset {
  id: AiProviderId;
  label: string;
  shortLabel: string;
  defaultModel: string;
  modelOptions: { value: string; label: string }[];
  keyPlaceholder: string;
  keyPortalUrl: string;
  keyPortalLabel: string;
  hasFreeTier: boolean;
  guideStepsBn: string[];
}

export const AI_PROVIDER_PRESETS: Record<AiProviderId, AiProviderPreset> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini (বিনামূল্যে ব্যবহারযোগ্য / প্রস্তাবিত)',
    shortLabel: 'Google Gemini',
    defaultModel: 'gemini-3.8-flash',
    modelOptions: [
      { value: 'gemini-3.8-flash', label: 'gemini-3.8-flash (প্রস্তাবিত — ডিফল্ট)' },
      { value: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (দ্রুততম)' },
      { value: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen (উচ্চতর বিশ্লেষণ)' },
    ],
    keyPlaceholder: 'AIzaSy...',
    keyPortalUrl: 'https://aistudio.google.com/apikey',
    keyPortalLabel: 'Google AI Studio (Get Free Gemini API Key)',
    hasFreeTier: true,
    guideStepsBn: [
      'নিচের "Google AI Studio" লিংকে ক্লিক করুন এবং আপনার সাধারণ Google (Gmail) অ্যাকাউন্ট দিয়ে সাইন ইন করুন।',
      '"Create API key" বাটনে ক্লিক করুন (বিনামূল্যে ব্যবহারের জন্য কোনো ক্রেডিট কার্ডের প্রয়োজন নেই)।',
      'তৈরি হওয়া API Key-টি কপি করে উপরের ঘরে পেস্ট করুন এবং "Test & Save Key" বাটনে ক্লিক করুন।',
    ],
  },
  openai: {
    id: 'openai',
    label: 'OpenAI (ChatGPT)',
    shortLabel: 'OpenAI (ChatGPT)',
    defaultModel: 'gpt-4o',
    modelOptions: [
      { value: 'gpt-4o', label: 'gpt-4o (প্রস্তাবিত)' },
      { value: 'gpt-4o-mini', label: 'gpt-4o-mini (সাশ্রয়ী ও দ্রুত)' },
      { value: 'gpt-4.1', label: 'gpt-4.1' },
    ],
    keyPlaceholder: 'sk-proj-...',
    keyPortalUrl: 'https://platform.openai.com/api-keys',
    keyPortalLabel: 'OpenAI Platform API Keys',
    hasFreeTier: false,
    guideStepsBn: [
      'নিচের "OpenAI Platform API Keys" লিংকে ক্লিক করে আপনার OpenAI অ্যাকাউন্টে লগইন করুন।',
      '"+ Create new secret key" বাটনে ক্লিক করে নতুন একটি Key তৈরি করুন (OpenAI API ব্যবহারের জন্য অ্যাকাউন্টে বিলিং/ক্রেডিট চালু থাকতে হবে)।',
      'কপি করা Key-টি উপরের বক্সে পেস্ট করে "Test & Save Key" বাটনে ক্লিক করুন।',
    ],
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    shortLabel: 'Anthropic (Claude)',
    defaultModel: 'claude-3-7-sonnet',
    modelOptions: [
      { value: 'claude-3-7-sonnet', label: 'claude-3-7-sonnet (প্রস্তাবিত)' },
      { value: 'claude-sonnet-4-20250514', label: 'claude-sonnet-4-20250514' },
      { value: 'claude-3-5-haiku-latest', label: 'claude-3-5-haiku-latest (দ্রুত)' },
    ],
    keyPlaceholder: 'sk-ant-api03-...',
    keyPortalUrl: 'https://console.anthropic.com/settings/keys',
    keyPortalLabel: 'Anthropic Console API Keys',
    hasFreeTier: false,
    guideStepsBn: [
      'নিচের "Anthropic Console API Keys" লিংকে ক্লিক করে Anthropic Console-এ সাইন ইন করুন।',
      '"Create Key" বাটনে ক্লিক করে একটি API Key জেনারেট করুন (ব্যবহারের জন্য ক্রেডিট ব্যালেন্স প্রয়োজন)।',
      'কপি করা Key-টি উপরের ইনপুটে দিয়ে "Test & Save Key" বাটনে ক্লিক করুন।',
    ],
  },
};

const BYOK_STORAGE_KEY = 'gov_doc_byok_ai_config_v1';
export const BYOK_CHANGE_EVENT = 'gov-doc-byok-config-changed';
export const OPEN_API_KEY_MODAL_EVENT = 'gov-doc-open-api-key-modal';

export function sanitizeGeminiModelName(model?: string): string {
  const clean = (model || '')
    .trim()
    .replace(/^(models\/)+/i, '');
  return clean || AI_PROVIDER_PRESETS.gemini.defaultModel;
}

export function getStoredByokConfig(): ByokAiConfig | null {
  try {
    const raw = localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ByokAiConfig>;
    if (!parsed.apiKey || !parsed.apiKey.trim()) return null;
    const provider: AiProviderId =
      parsed.provider === 'openai' || parsed.provider === 'anthropic'
        ? parsed.provider
        : 'gemini';
    const rawModel =
      parsed.model && parsed.model.trim()
        ? parsed.model.trim()
        : AI_PROVIDER_PRESETS[provider].defaultModel;
    const model =
      provider === 'gemini' ? sanitizeGeminiModelName(rawModel) : rawModel;
    return {
      provider,
      model,
      apiKey: parsed.apiKey.trim(),
      verifiedAt: parsed.verifiedAt,
    };
  } catch {
    return null;
  }
}

export function saveStoredByokConfig(config: ByokAiConfig): void {
  const rawModel =
    config.model.trim() || AI_PROVIDER_PRESETS[config.provider].defaultModel;
  const clean: ByokAiConfig = {
    provider: config.provider,
    model:
      config.provider === 'gemini' ? sanitizeGeminiModelName(rawModel) : rawModel,
    apiKey: config.apiKey.trim(),
    verifiedAt: config.verifiedAt || new Date().toISOString(),
  };
  localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(clean));
  window.dispatchEvent(new CustomEvent(BYOK_CHANGE_EVENT));
}

export function clearStoredByokConfig(): void {
  localStorage.removeItem(BYOK_STORAGE_KEY);
  window.dispatchEvent(new CustomEvent(BYOK_CHANGE_EVENT));
}

export function hasSavedByokKey(): boolean {
  return Boolean(getStoredByokConfig()?.apiKey);
}

export interface RetryProgressCallback {
  (attempt: number, maxRetries: number, statusMessageBn: string): void;
}

export class WebAiClientError extends Error {
  public httpStatus: number;
  public errorCode: string;
  public isRetryable: boolean;

  constructor(
    message: string,
    httpStatus = 500,
    errorCode = 'UNKNOWN',
    isRetryable = false
  ) {
    super(message);
    this.name = 'WebAiClientError';
    this.httpStatus = httpStatus;
    this.errorCode = errorCode;
    this.isRetryable = isRetryable;
  }
}

export interface UnifiedAiAttachment {
  mimeType: string;
  base64Data: string;
  fileName?: string;
}

export interface UnifiedWebAiRequest {
  systemInstruction?: string;
  prompt: string;
  expectJson?: boolean;
  maxTokens?: number;
  attachment?: UnifiedAiAttachment;
  configOverride?: ByokAiConfig;
  onRetryProgress?: RetryProgressCallback;
}

export interface UnifiedWebAiResponse<T = string> {
  text: string;
  json?: T;
  provider: AiProviderId;
  model: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function extractJsonFromModelText<T = any>(rawText: string): T {
  const normalized = normalizeBanglaNFC(rawText).trim();
  if (!normalized) {
    throw new Error('এআই মডেল থেকে খালি উত্তর এসেছে।');
  }

  // Try direct parse first
  try {
    return deepNormalizeNFC(JSON.parse(normalized) as T);
  } catch {
    // Strip markdown code fences if present
  }

  const fenceMatch = normalized.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    try {
      return deepNormalizeNFC(JSON.parse(fenceMatch[1].trim()) as T);
    } catch {
      // Fall through to brace extraction
    }
  }

  const firstObj = normalized.indexOf('{');
  const firstArr = normalized.indexOf('[');
  let start = -1;
  let end = -1;

  if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) {
    start = firstObj;
    end = normalized.lastIndexOf('}');
  } else if (firstArr !== -1) {
    start = firstArr;
    end = normalized.lastIndexOf(']');
  }

  if (start !== -1 && end > start) {
    const sliced = normalized.slice(start, end + 1);
    return deepNormalizeNFC(JSON.parse(sliced) as T);
  }

  throw new Error('এআই উত্তরটি সঠিক JSON ফরম্যাটে পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
}

function sendJsonPostViaXhr(
  url: string,
  payload: unknown
): Promise<{ status: number; data: any }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 120000;

    xhr.onload = () => {
      let parsed: any = {};
      try {
        parsed = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        parsed = {};
      }
      resolve({ status: xhr.status, data: parsed });
    };

    xhr.onerror = () => {
      reject(new Error('Failed to fetch: XMLHttpRequest network error'));
    };

    xhr.ontimeout = () => {
      reject(new Error('ETIMEDOUT: Gemini API request timed out'));
    };

    xhr.send(JSON.stringify(payload));
  });
}

function sendGetViaXhr(
  url: string
): Promise<{ status: number; data: any }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.timeout = 30000;

    xhr.onload = () => {
      let parsed: any = {};
      try {
        parsed = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        parsed = {};
      }
      resolve({ status: xhr.status, data: parsed });
    };

    xhr.onerror = () => {
      reject(new Error('Failed to fetch: XMLHttpRequest network error'));
    };

    xhr.ontimeout = () => {
      reject(new Error('ETIMEDOUT: Gemini models request timed out'));
    };

    xhr.send();
  });
}

export async function fetchAvailableGeminiModelsViaXhr(
  apiKey: string
): Promise<{ value: string; label: string }[]> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) return [];

  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
    trimmedKey
  )}`;
  const { status, data } = await sendGetViaXhr(url);

  if (status < 200 || status >= 300) {
    const msg = data?.error?.message || `Gemini Models HTTP ${status} error`;
    const classified = classifyAiError(msg, status);
    throw new WebAiClientError(
      classified.userMessageBn,
      classified.httpStatus,
      classified.code,
      classified.isRetryable
    );
  }

  const rawModels: any[] = Array.isArray(data?.models) ? data.models : [];
  const preferredOrder = [
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-2.5-pro',
    'gemini-2.5-flash-lite',
  ];

  const filtered = rawModels
    .filter((m) => {
      const methods: string[] = Array.isArray(m?.supportedGenerationMethods)
        ? m.supportedGenerationMethods
        : [];
      if (!methods.includes('generateContent')) return false;
      const id = sanitizeGeminiModelName(m?.name || '');
      if (/embedding|aqa|imagen|veo|lyria|tts|transcribe/i.test(id)) {
        return false;
      }
      return Boolean(id);
    })
    .map((m) => {
      const cleanId = sanitizeGeminiModelName(m?.name || '');
      const display =
        typeof m?.displayName === 'string' && m.displayName.trim()
          ? m.displayName.trim()
          : cleanId;
      return {
        value: cleanId,
        label: display !== cleanId ? `${cleanId} (${display})` : cleanId,
      };
    });

  // Deduplicate and sort preferred active models first
  const seen = new Set<string>();
  const unique = filtered.filter((item) => {
    if (seen.has(item.value)) return false;
    seen.add(item.value);
    return true;
  });

  unique.sort((a, b) => {
    const idxA = preferredOrder.indexOf(a.value);
    const idxB = preferredOrder.indexOf(b.value);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.value.localeCompare(b.value);
  });

  return unique;
}

async function callGeminiRest(
  config: ByokAiConfig,
  req: UnifiedWebAiRequest
): Promise<string> {
  const cleanModel = sanitizeGeminiModelName(config.model);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cleanModel
  )}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`;

  const parts: Array<
    | { text: string }
    | { inline_data: { mime_type: string; data: string } }
  > = [];

  if (req.attachment) {
    parts.push({
      inline_data: {
        mime_type: req.attachment.mimeType,
        data: req.attachment.base64Data,
      },
    });
  }
  parts.push({ text: req.prompt });

  const body: Record<string, unknown> = {
    contents: [{ parts }],
  };

  if (req.systemInstruction && req.systemInstruction.trim()) {
    body.systemInstruction = {
      parts: [{ text: req.systemInstruction }],
    };
  }

  const generationConfig: Record<string, unknown> = {};
  if (req.expectJson) {
    generationConfig.responseMimeType = 'application/json';
  }
  if (req.maxTokens) {
    generationConfig.maxOutputTokens = req.maxTokens;
  }
  if (Object.keys(generationConfig).length > 0) {
    body.generationConfig = generationConfig;
  }

  const { status, data } = await sendJsonPostViaXhr(endpoint, body);

  if (status < 200 || status >= 300) {
    const msg =
      data?.error?.message || `Gemini API HTTP ${status} error`;
    const classified = classifyAiError(msg, status);
    throw new WebAiClientError(
      classified.userMessageBn,
      classified.httpStatus,
      classified.code,
      classified.isRetryable
    );
  }

  const responseParts: Array<{ text?: string; thought?: boolean }> =
    Array.isArray(data?.candidates?.[0]?.content?.parts)
      ? data.candidates[0].content.parts
      : [];
  const firstPartText =
    typeof data?.candidates?.[0]?.content?.parts?.[0]?.text === 'string' &&
    !data?.candidates?.[0]?.content?.parts?.[0]?.thought
      ? data.candidates[0].content.parts[0].text
      : '';
  const joinedText = responseParts
    .filter((p) => !p?.thought && typeof p?.text === 'string')
    .map((p) => p.text || '')
    .join('')
    .trim();
  const text = (joinedText || firstPartText).trim();

  if (!text) {
    throw new WebAiClientError(
      'Google Gemini থেকে কোনো টেক্সট উত্তর পাওয়া যায়নি।',
      500,
      'UNKNOWN',
      true
    );
  }

  return normalizeBanglaNFC(text);
}

async function callOpenAiAudioWhisper(
  config: ByokAiConfig,
  attachment: UnifiedAiAttachment,
  prompt: string
): Promise<string> {
  const binaryStr = atob(attachment.base64Data);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  const ext = attachment.mimeType.includes('mp4')
    ? 'mp4'
    : attachment.mimeType.includes('wav')
    ? 'wav'
    : 'webm';
  const blob = new Blob([bytes], { type: attachment.mimeType || 'audio/webm' });

  const formData = new FormData();
  formData.append('file', blob, attachment.fileName || `voice.${ext}`);
  formData.append('model', 'whisper-1');
  formData.append('language', 'bn');
  if (prompt) {
    formData.append('prompt', prompt.slice(0, 400));
  }

  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `OpenAI Whisper HTTP ${res.status}`;
    const classified = classifyAiError(msg, res.status);
    throw new WebAiClientError(
      classified.userMessageBn,
      classified.httpStatus,
      classified.code,
      classified.isRetryable
    );
  }

  return normalizeBanglaNFC(data?.text || '');
}

async function callOpenAiRest(
  config: ByokAiConfig,
  req: UnifiedWebAiRequest
): Promise<string> {
  if (req.attachment && req.attachment.mimeType.startsWith('audio/')) {
    return callOpenAiAudioWhisper(config, req.attachment, req.prompt);
  }

  const messages: Array<{ role: string; content: unknown }> = [];
  const systemText = [
    req.systemInstruction || '',
    req.expectJson
      ? 'Always respond strictly with valid JSON matching the requested schema (no markdown fences).'
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  if (systemText) {
    messages.push({ role: 'system', content: systemText });
  }

  if (req.attachment) {
    const contentBlocks: Array<Record<string, unknown>> = [];
    if (req.attachment.mimeType === 'application/pdf') {
      contentBlocks.push({
        type: 'file',
        file: {
          filename: req.attachment.fileName || 'document.pdf',
          file_data: `data:application/pdf;base64,${req.attachment.base64Data}`,
        },
      });
    } else if (req.attachment.mimeType.startsWith('image/')) {
      contentBlocks.push({
        type: 'image_url',
        image_url: {
          url: `data:${req.attachment.mimeType};base64,${req.attachment.base64Data}`,
        },
      });
    }
    contentBlocks.push({ type: 'text', text: req.prompt });
    messages.push({ role: 'user', content: contentBlocks });
  } else {
    messages.push({ role: 'user', content: req.prompt });
  }

  const body: Record<string, unknown> = {
    model: config.model,
    messages,
  };
  if (req.expectJson) {
    body.response_format = { type: 'json_object' };
  }
  if (req.maxTokens) {
    body.max_tokens = req.maxTokens;
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `OpenAI API HTTP ${res.status} error`;
    const classified = classifyAiError(msg, res.status);
    throw new WebAiClientError(
      classified.userMessageBn,
      classified.httpStatus,
      classified.code,
      classified.isRetryable
    );
  }

  const text = (data?.choices?.[0]?.message?.content || '').trim();
  if (!text) {
    throw new WebAiClientError(
      'OpenAI থেকে কোনো উত্তর পাওয়া যায়নি।',
      500,
      'UNKNOWN',
      true
    );
  }

  return normalizeBanglaNFC(text);
}

async function sendAnthropicMessagesRequest(
  apiKey: string,
  modelId: string,
  req: UnifiedWebAiRequest
): Promise<{ res: Response; data: any }> {
  const systemText = [
    req.systemInstruction || '',
    req.expectJson
      ? 'CRITICAL: Output ONLY valid raw JSON matching the requested schema. Do not wrap in markdown or add extra commentary.'
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const contentBlocks: Array<Record<string, unknown>> = [];
  if (req.attachment) {
    if (req.attachment.mimeType === 'application/pdf') {
      contentBlocks.push({
        type: 'document',
        source: {
          type: 'base64',
          media_type: 'application/pdf',
          data: req.attachment.base64Data,
        },
      });
    } else if (req.attachment.mimeType.startsWith('image/')) {
      contentBlocks.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: req.attachment.mimeType,
          data: req.attachment.base64Data,
        },
      });
    }
  }
  contentBlocks.push({ type: 'text', text: req.prompt });

  const body: Record<string, unknown> = {
    model: modelId,
    max_tokens: req.maxTokens || 4096,
    messages: [{ role: 'user', content: contentBlocks }],
  };
  if (systemText) {
    body.system = systemText;
  }

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

async function callAnthropicRest(
  config: ByokAiConfig,
  req: UnifiedWebAiRequest
): Promise<string> {
  if (req.attachment && req.attachment.mimeType.startsWith('audio/')) {
    throw new WebAiClientError(
      'Anthropic Claude সরাসরি অডিও ফাইল ট্রান্সক্রাইব করে না। অডিও ট্রান্সক্রিপশনের জন্য ব্রাউজার স্পিচ ইনপুট ব্যবহার করুন অথবা API Key সেটিংস থেকে Google Gemini / OpenAI নির্বাচন করুন।',
      400,
      'BAD_REQUEST',
      false
    );
  }

  const primaryModel =
    config.model === 'claude-3-7-sonnet'
      ? 'claude-3-7-sonnet-latest'
      : config.model;

  let { res, data } = await sendAnthropicMessagesRequest(
    config.apiKey,
    primaryModel,
    req
  );

  // Fallback dated ID if -latest alias returns 404
  if (!res.ok && res.status === 404 && primaryModel === 'claude-3-7-sonnet-latest') {
    ({ res, data } = await sendAnthropicMessagesRequest(
      config.apiKey,
      'claude-3-7-sonnet-20250219',
      req
    ));
  }

  if (!res.ok) {
    const msg =
      data?.error?.message || `Anthropic API HTTP ${res.status} error`;
    const classified = classifyAiError(msg, res.status);
    throw new WebAiClientError(
      classified.userMessageBn,
      classified.httpStatus,
      classified.code,
      classified.isRetryable
    );
  }

  const text = (data?.content || [])
    .filter((b: any) => b?.type === 'text')
    .map((b: any) => b?.text || '')
    .join('')
    .trim();

  if (!text) {
    throw new WebAiClientError(
      'Anthropic Claude থেকে কোনো উত্তর পাওয়া যায়নি।',
      500,
      'UNKNOWN',
      true
    );
  }

  return normalizeBanglaNFC(text);
}

/**
 * Single Unified Web AI Service Function
 * Routes all letter-generation, parsing, revision, layout analysis, and OCR calls
 * directly from the browser to the user's selected provider (Gemini / OpenAI / Anthropic)
 * using their BYOK key in localStorage, with exponential backoff retries & NFC cleanup.
 */
export async function callUnifiedWebAI<T = string>(
  req: UnifiedWebAiRequest
): Promise<UnifiedWebAiResponse<T>> {
  const activeConfig = req.configOverride || getStoredByokConfig();

  if (!activeConfig || !activeConfig.apiKey) {
    const msg =
      'কোনো AI API Key সংরক্ষিত নেই। অনুগ্রহ করে আপনার Google Gemini, OpenAI অথবা Claude API Key যোগ করে যাচাই করুন।';
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(OPEN_API_KEY_MODAL_EVENT, { detail: { message: msg } })
      );
    }
    throw new WebAiClientError(msg, 401, 'MISSING_API_KEY', false);
  }

  const maxRetries = req.configOverride ? 0 : AI_RETRY_CONFIG.maxRetries;
  let lastErr: WebAiClientError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      let rawText = '';
      if (activeConfig.provider === 'openai') {
        rawText = await callOpenAiRest(activeConfig, req);
      } else if (activeConfig.provider === 'anthropic') {
        rawText = await callAnthropicRest(activeConfig, req);
      } else {
        rawText = await callGeminiRest(activeConfig, req);
      }

      const normalizedText = normalizeBanglaNFC(rawText);
      if (req.expectJson) {
        const parsedJson = extractJsonFromModelText<T>(normalizedText);
        return {
          text: normalizedText,
          json: deepNormalizeNFC(parsedJson),
          provider: activeConfig.provider,
          model: activeConfig.model,
        };
      }

      return {
        text: normalizedText,
        provider: activeConfig.provider,
        model: activeConfig.model,
      };
    } catch (err: unknown) {
      if (err instanceof WebAiClientError) {
        lastErr = err;
      } else {
        const classified = classifyAiError(err);
        lastErr = new WebAiClientError(
          classified.userMessageBn,
          classified.httpStatus,
          classified.code,
          classified.isRetryable
        );
      }

      if (!lastErr.isRetryable || attempt >= maxRetries) {
        throw lastErr;
      }

      const delayMs = Math.min(
        AI_RETRY_CONFIG.baseRetryDelayMs * Math.pow(2, attempt),
        AI_RETRY_CONFIG.maxRetryDelayMs
      );
      if (req.onRetryProgress) {
        req.onRetryProgress(
          attempt + 1,
          maxRetries,
          `এআই সার্ভার ব্যস্ত — পুনরায় চেষ্টা করা হচ্ছে (${attempt + 1}/${maxRetries})...`
        );
      }
      await sleep(delayMs);
    }
  }

  throw (
    lastErr ||
    new WebAiClientError(
      'এআই অনুরোধ সম্পন্ন করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।',
      500,
      'UNKNOWN',
      false
    )
  );
}

/**
 * Verifies an API key with a tiny live test request before saving to localStorage.
 */
export async function testAndVerifyByokKey(
  config: ByokAiConfig
): Promise<{ ok: true; verifiedAt: string; resolvedModel: string }> {
  const trimmedKey = config.apiKey.trim();
  if (!trimmedKey) {
    throw new WebAiClientError(
      'অনুগ্রহ করে প্রথমে আপনার API Key লিখুন বা পেস্ট করুন।',
      400,
      'BAD_REQUEST',
      false
    );
  }

  const rawModel =
    config.model.trim() || AI_PROVIDER_PRESETS[config.provider].defaultModel;
  const cleanConfig: ByokAiConfig = {
    provider: config.provider,
    model:
      config.provider === 'gemini' ? sanitizeGeminiModelName(rawModel) : rawModel,
    apiKey: trimmedKey,
  };

  try {
    await callUnifiedWebAI({
      prompt: 'Reply with the single word OK.',
      maxTokens: cleanConfig.provider === 'gemini' ? 512 : 16,
      configOverride: cleanConfig,
    });
  } catch (err) {
    // If Gemini returns 404 for the selected model ID, auto-discover the key's supported generateContent models and retry once
    if (
      cleanConfig.provider === 'gemini' &&
      err instanceof WebAiClientError &&
      err.httpStatus === 404
    ) {
      const available = await fetchAvailableGeminiModelsViaXhr(trimmedKey).catch(
        () => []
      );
      const fallbackModel = available.find(
        (m) => m.value !== cleanConfig.model
      )?.value;
      if (!fallbackModel) {
        throw err;
      }
      cleanConfig.model = fallbackModel;
      await callUnifiedWebAI({
        prompt: 'Reply with the single word OK.',
        maxTokens: 512,
        configOverride: cleanConfig,
      });
    } else {
      throw err;
    }
  }

  const verifiedAt = new Date().toISOString();
  saveStoredByokConfig({ ...cleanConfig, verifiedAt });
  return { ok: true, verifiedAt, resolvedModel: cleanConfig.model };
}
