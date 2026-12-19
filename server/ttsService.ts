import type { UILanguage } from '../src/types/analysis.js';
import { sanitizeText } from './groqService.js';

export type TtsProviderName = 'sarvam' | 'google-tts';

export interface TtsSynthesisResult {
  ok: boolean;
  status: number;
  code?: string;
  errorMessage?: string;
  audioBase64?: string;
  mimeType?: string;
  provider?: TtsProviderName;
  languageCode?: string;
}

const LOCALE_MAP: Record<UILanguage, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  ta: 'ta-IN',
};

const GOOGLE_VOICE_MAP: Record<
  UILanguage,
  { languageCode: string; name: string; ssmlGender: 'FEMALE' }
> = {
  en: { languageCode: 'en-IN', name: 'en-IN-Wavenet-A', ssmlGender: 'FEMALE' },
  hi: { languageCode: 'hi-IN', name: 'hi-IN-Wavenet-A', ssmlGender: 'FEMALE' },
  te: { languageCode: 'te-IN', name: 'te-IN-Standard-A', ssmlGender: 'FEMALE' },
  kn: { languageCode: 'kn-IN', name: 'kn-IN-Wavenet-A', ssmlGender: 'FEMALE' },
  ta: { languageCode: 'ta-IN', name: 'ta-IN-Wavenet-A', ssmlGender: 'FEMALE' },
};

function detectScriptLang(text: string, fallback: UILanguage): UILanguage {
  const counts: Array<{ lang: UILanguage; count: number }> = [
    { lang: 'hi', count: (text.match(/[\u0900-\u097F]/g) || []).length },
    { lang: 'te', count: (text.match(/[\u0C00-\u0C7F]/g) || []).length },
    { lang: 'kn', count: (text.match(/[\u0C80-\u0CFF]/g) || []).length },
    { lang: 'ta', count: (text.match(/[\u0B80-\u0BFF]/g) || []).length },
  ];
  counts.sort((a, b) => b.count - a.count);
  return counts[0].count >= 2 ? counts[0].lang : fallback;
}

function isValidKey(raw: string | undefined): raw is string {
  const trimmed = (raw || '').trim();
  return (
    trimmed.length >= 12 &&
    !trimmed.toLowerCase().includes('your_actual') &&
    !trimmed.toLowerCase().includes('replace_with')
  );
}

function cleanSpeechText(raw: unknown): string {
  return sanitizeText(raw, 2000)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>~]/g, ' ')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isCloudTtsConfigured(): {
  configured: boolean;
  provider: TtsProviderName | null;
} {
  if (isValidKey(process.env.SARVAM_API_KEY)) {
    return { configured: true, provider: 'sarvam' };
  }
  if (isValidKey(process.env.GOOGLE_TTS_API_KEY)) {
    return { configured: true, provider: 'google-tts' };
  }
  return { configured: false, provider: null };
}

export async function synthesizeMultilingualSpeech(
  params: { text: unknown; lang?: unknown },
  fetchImpl: typeof fetch = fetch
): Promise<TtsSynthesisResult> {
  const cleaned = cleanSpeechText(params.text);
  if (!cleaned) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      errorMessage: 'Text is required for speech synthesis.',
    };
  }

  const rawLang = String(params.lang || 'en').toLowerCase().trim();
  const baseLang: UILanguage = ['en', 'hi', 'te', 'kn', 'ta'].includes(rawLang)
    ? (rawLang as UILanguage)
    : 'en';
  const effectiveLang = detectScriptLang(cleaned, baseLang);
  const locale = LOCALE_MAP[effectiveLang];

  const sarvamKey = process.env.SARVAM_API_KEY?.trim();
  const googleTtsKey = process.env.GOOGLE_TTS_API_KEY?.trim();

  if (!isValidKey(sarvamKey) && !isValidKey(googleTtsKey)) {
    return {
      ok: false,
      status: 503,
      code: 'TTS_NOT_CONFIGURED',
      languageCode: locale,
      errorMessage:
        'Cloud TTS is not configured on the server. Set SARVAM_API_KEY or GOOGLE_TTS_API_KEY.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    if (isValidKey(sarvamKey)) {
      const model = (process.env.SARVAM_TTS_MODEL || 'bulbul:v3').trim() || 'bulbul:v3';
      const speaker = (process.env.SARVAM_TTS_SPEAKER || 'priya').trim() || 'priya';

      const resp = await fetchImpl('https://api.sarvam.ai/text-to-speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': sarvamKey,
        },
        body: JSON.stringify({
          text: cleaned.slice(0, 1500),
          target_language_code: locale,
          model,
          speaker,
          output_audio_codec: 'mp3',
          pace: 1.0,
        }),
        signal: controller.signal,
      });

      if (!resp.ok) {
        return {
          ok: false,
          status: resp.status === 429 ? 429 : 502,
          code: resp.status === 429 ? 'TTS_RATE_LIMITED' : 'TTS_PROVIDER_ERROR',
          languageCode: locale,
          errorMessage: `Cloud TTS request failed (HTTP ${resp.status}).`,
        };
      }

      const json = (await resp.json()) as { audios?: unknown };
      const audioBase64 =
        Array.isArray(json.audios) && typeof json.audios[0] === 'string'
          ? json.audios[0].trim()
          : '';
      if (!audioBase64 || !/^[A-Za-z0-9+/=]+$/.test(audioBase64)) {
        return {
          ok: false,
          status: 502,
          code: 'TTS_INVALID_AUDIO',
          languageCode: locale,
          errorMessage: 'Cloud TTS provider returned invalid audio data.',
        };
      }

      return {
        ok: true,
        status: 200,
        audioBase64,
        mimeType: 'audio/mpeg',
        provider: 'sarvam',
        languageCode: locale,
      };
    }

    // Google Cloud Text-to-Speech fallback provider
    const voice = GOOGLE_VOICE_MAP[effectiveLang];
    const resp = await fetchImpl('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': googleTtsKey!,
      },
      body: JSON.stringify({
        input: { text: cleaned.slice(0, 1500) },
        voice,
        audioConfig: {
          audioEncoding: 'MP3',
          speakingRate: 1.02,
        },
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status === 429 ? 429 : 502,
        code: resp.status === 429 ? 'TTS_RATE_LIMITED' : 'TTS_PROVIDER_ERROR',
        languageCode: locale,
        errorMessage: `Google Cloud TTS request failed (HTTP ${resp.status}).`,
      };
    }

    const json = (await resp.json()) as { audioContent?: unknown };
    const audioBase64 = typeof json.audioContent === 'string' ? json.audioContent.trim() : '';
    if (!audioBase64 || !/^[A-Za-z0-9+/=]+$/.test(audioBase64)) {
      return {
        ok: false,
        status: 502,
        code: 'TTS_INVALID_AUDIO',
        languageCode: locale,
        errorMessage: 'Google Cloud TTS returned invalid audio data.',
      };
    }

    return {
      ok: true,
      status: 200,
      audioBase64,
      mimeType: 'audio/mpeg',
      provider: 'google-tts',
      languageCode: locale,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      code: isTimeout ? 'TTS_TIMEOUT' : 'TTS_UNAVAILABLE',
      languageCode: locale,
      errorMessage: isTimeout
        ? 'Cloud TTS request timed out. Please try again.'
        : 'Unable to reach Cloud TTS provider.',
    };
  } finally {
    clearTimeout(timer);
  }
}
