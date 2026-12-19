import type {
  GroqCombinedAnalysisResponse,
  GroqImageAnalysisResponse,
  GroqLinkAnalysisResponse,
  GroqMessageAnalysisResponse,
  UILanguage,
} from '../types/analysis';

export interface BackendHealthStatus {
  reachable: boolean;
  groqConfigured: boolean;
  textModel: string;
  visionModel: string;
}

export type ModelVerificationStatus =
  | 'AVAILABLE'
  | 'UNAVAILABLE'
  | 'INFERENCE_FAILED'
  | 'AUTHENTICATION_ERROR'
  | 'RATE_LIMITED'
  | 'TEST_CONFIGURATION_ERROR'
  | 'CONNECTION_ERROR'
  | 'TESTING';

export interface ConnectionTestResult {
  success: boolean;
  backend_status: 'CONNECTED' | 'DISCONNECTED';
  api_key_status: 'CONFIGURED' | 'MISSING' | 'INVALID';
  api_connected: boolean;
  status: number;
  text_model: string;
  text_model_status: ModelVerificationStatus;
  text_model_available: boolean;
  vision_model: string;
  vision_model_status: ModelVerificationStatus;
  vision_model_available: boolean;
  message: string;
  text_error?: string;
  vision_error?: string;
  rateLimitInfo?: {
    remainingRequests?: string;
    remainingTokens?: string;
    retryAfter?: string;
  };
  error?: string;
  testedAt: string;
}

export interface GroqApiResponse<T> {
  ok: boolean;
  code?: string;
  category?: string;
  error?: string;
  rateLimitInfo?: ConnectionTestResult['rateLimitInfo'];
  data?: T;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatApiResponse {
  success: boolean;
  code?: string;
  reply?: string;
  model?: string;
  error?: string;
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env?.VITE_API_BASE_URL?.trim();
  if (configured) {
    if (
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
      (window.location.port === '5173' || window.location.port === '4173') &&
      (configured === 'http://localhost:8787' || configured === 'http://127.0.0.1:8787')
    ) {
      return '';
    }
    return configured.replace(/\/+$/, '');
  }

  // In production (single Render Web Service) or Vite dev/preview proxy, use relative /api paths
  return '';
}

export function getPublicWebsiteUrl(): string {
  const envUrl = import.meta.env?.VITE_PUBLIC_APP_URL?.trim();
  if (envUrl) return envUrl;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return '';
}

export function isValidHttpUrl(raw: string): boolean {
  if (!raw || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function checkBackendHealth(): Promise<BackendHealthStatus> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/health`, { method: 'GET' });
    if (!res.ok) {
      return { reachable: false, groqConfigured: false, textModel: '', visionModel: '' };
    }
    const json = (await res.json()) as {
      groqConfigured?: boolean;
      textModel?: string;
      visionModel?: string;
    };
    return {
      reachable: true,
      groqConfigured: Boolean(json.groqConfigured),
      textModel: json.textModel || '',
      visionModel: json.visionModel || '',
    };
  } catch {
    return { reachable: false, groqConfigured: false, textModel: '', visionModel: '' };
  }
}

export async function testGroqBackendConnection(): Promise<ConnectionTestResult> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/test-connection`, { method: 'POST' });
    return (await res.json()) as ConnectionTestResult;
  } catch {
    return {
      success: false,
      backend_status: 'DISCONNECTED',
      api_key_status: 'MISSING',
      api_connected: false,
      status: 503,
      text_model: '',
      text_model_status: 'CONNECTION_ERROR',
      text_model_available: false,
      vision_model: '',
      vision_model_status: 'CONNECTION_ERROR',
      vision_model_available: false,
      message: 'Backend server is unreachable. Start it with `npm run server` or `python app.py`.',
      error: 'Backend server is unreachable.',
      testedAt: new Date().toISOString(),
    };
  }
}

async function postGroqEndpoint<T>(
  endpoint: string,
  payload: Record<string, unknown>
): Promise<GroqApiResponse<T>> {
  const targetUrl = `${getApiBaseUrl()}${endpoint}`;
  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    let json: GroqApiResponse<T> | null = null;
    try {
      json = (await res.json()) as GroqApiResponse<T>;
    } catch {
      return {
        ok: false,
        code: 'GROQ_UNAVAILABLE',
        error: `Backend API returned HTTP ${res.status} (non-JSON response) from ${targetUrl}. Ensure the backend server is running or VITE_API_BASE_URL is configured.`,
      };
    }

    if (!res.ok || !json.ok || !json.data) {
      return {
        ok: false,
        code: json.code || 'GROQ_UNAVAILABLE',
        category: json.category,
        error: json.error || `Backend returned HTTP ${res.status}. Check backend configuration.`,
        rateLimitInfo: json.rateLimitInfo,
      };
    }

    return { ok: true, data: json.data, rateLimitInfo: json.rateLimitInfo };
  } catch {
    return {
      ok: false,
      code: 'GROQ_UNAVAILABLE',
      error: `Backend server is unreachable at ${targetUrl || '/api'}. Ensure the backend is running (npm run server).`,
    };
  }
}

export function analyzeMessageWithGroqApi(message: string, uiLang: UILanguage) {
  return postGroqEndpoint<GroqMessageAnalysisResponse>('/api/ai/analyze-message', {
    message,
    uiLang,
  });
}

export function analyzeLinkWithGroqApi(
  url: string,
  associatedMessage: string,
  claimedLender: string,
  uiLang: UILanguage
) {
  return postGroqEndpoint<GroqLinkAnalysisResponse>('/api/analyze/link', {
    url,
    associatedMessage,
    claimedLender,
    uiLang,
  });
}

export function analyzeImageWithGroqApi(
  imageDataUrl: string,
  uiLang: UILanguage,
  ocrHint?: string
) {
  return postGroqEndpoint<GroqImageAnalysisResponse>('/api/analyze/image', {
    imageDataUrl,
    ocrHint,
    uiLang,
  });
}

export function analyzeCombinedWithGroqApi(
  message: string,
  url: string,
  imageDataUrl: string,
  uiLang: UILanguage
) {
  return postGroqEndpoint<GroqCombinedAnalysisResponse>('/api/analyze/combined', {
    message,
    url,
    imageDataUrl,
    uiLang,
  });
}

export interface ChatRequestOptions {
  message: string;
  conversationHistory: ChatTurn[];
  imageDataUrl?: string;
  documentText?: string;
  documentName?: string;
  uiLang?: UILanguage;
  signal?: AbortSignal;
}

export async function sendChatMessageToGroqApi(
  options: ChatRequestOptions
): Promise<ChatApiResponse> {
  const targetUrl = `${getApiBaseUrl()}/api/ai/chat`;
  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: options.message,
        conversationHistory: options.conversationHistory,
        imageDataUrl: options.imageDataUrl,
        documentText: options.documentText,
        documentName: options.documentName,
        uiLang: options.uiLang,
      }),
      signal: options.signal,
    });
    let json: ChatApiResponse | null = null;
    try {
      json = (await res.json()) as ChatApiResponse;
    } catch {
      return {
        success: false,
        code: 'GROQ_UNAVAILABLE',
        error: `Backend API returned HTTP ${res.status} (non-JSON response). Ensure the backend server is running.`,
      };
    }
    if (!res.ok || !json.success || !json.reply) {
      return {
        success: false,
        code: json.code || 'GROQ_UNAVAILABLE',
        error: json.error || 'AI Assistant is currently unavailable.',
      };
    }
    return json;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        success: false,
        code: 'ABORTED',
        error: 'Generation stopped by user.',
      };
    }
    return {
      success: false,
      code: 'GROQ_UNAVAILABLE',
      error: `Backend server is unreachable at ${targetUrl}. Ensure the backend is running (npm run server).`,
    };
  }
}
