import type { UILanguage } from '../types/analysis';

const LANG_CODES: Record<UILanguage, string[]> = {
  en: ['en-IN', 'en-GB', 'en-US', 'en'],
  kn: ['kn-IN', 'kn'],
  hi: ['hi-IN', 'hi'],
  te: ['te-IN', 'te'],
  ta: ['ta-IN', 'ta'],
};

export const LANGUAGE_DISPLAY_NAMES: Record<UILanguage, string> = {
  en: 'English',
  kn: 'Kannada',
  hi: 'Hindi',
  te: 'Telugu',
  ta: 'Tamil',
};

const FEMALE_VOICE_HINTS = [
  'female',
  'woman',
  'lady',
  'neerja',
  'swara',
  'sapna',
  'kalpana',
  'heera',
  'priya',
  'shruti',
  'pallavi',
  'kalai',
  'kavya',
  'kanya',
  'lekha',
  'veena',
  'meera',
  'ananya',
  'aria',
  'jenny',
  'zira',
  'samantha',
  'karen',
  'victoria',
  'serena',
  'tessa',
  'moira',
];

const MALE_VOICE_HINTS = [
  'male',
  'ravi',
  'hemant',
  'prabhat',
  'madhur',
  'mohan',
  'gagan',
  'valluvar',
  'david',
  'mark',
  'george',
  'daniel',
  'alex',
  'rishi',
];

/**
 * Detects the dominant regional script in text (Hindi, Telugu, Kannada, Tamil)
 * so TTS and chat stay synchronized with the actual response/input language.
 */
export function detectSpeechLanguage(text: string, preferredLang: UILanguage): UILanguage {
  if (!text) return preferredLang;

  const counts: Array<{ lang: UILanguage; count: number }> = [
    { lang: 'hi', count: (text.match(/[\u0900-\u097F]/g) || []).length },
    { lang: 'te', count: (text.match(/[\u0C00-\u0C7F]/g) || []).length },
    { lang: 'kn', count: (text.match(/[\u0C80-\u0CFF]/g) || []).length },
    { lang: 'ta', count: (text.match(/[\u0B80-\u0BFF]/g) || []).length },
  ];

  counts.sort((a, b) => b.count - a.count);
  if (counts[0].count >= 2) {
    return counts[0].lang;
  }
  return preferredLang;
}

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>~]/g, ' ')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreVoice(voice: SpeechSynthesisVoice, targetLangs: string[]): number {
  const vLang = voice.lang.toLowerCase();
  const vName = voice.name.toLowerCase();

  let score = 0;

  // Language match priority
  const exactIdx = targetLangs.findIndex((code) => vLang === code.toLowerCase());
  if (exactIdx !== -1) {
    score += 100 - exactIdx * 10;
  } else if (targetLangs.some((code) => vLang.startsWith(code.split('-')[0].toLowerCase()))) {
    score += 60;
  } else {
    return -1; // Language mismatch
  }

  // Prefer instant local voices first to avoid 3-5s cloud TTS startup latency,
  // while still preferring female voices above all.
  if (voice.localService) {
    score += 25;
  } else if (vName.includes('natural') || vName.includes('google')) {
    score += 10;
  }

  // Strongly prefer female voices
  if (FEMALE_VOICE_HINTS.some((hint) => vName.includes(hint))) {
    score += 50;
  }

  // Penalize known male voices
  if (MALE_VOICE_HINTS.some((hint) => vName.includes(hint))) {
    score -= 45;
  }

  return score;
}

export function selectFemaleVoice(
  voices: SpeechSynthesisVoice[],
  uiLang: UILanguage
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  const targetLangs = LANG_CODES[uiLang] || LANG_CODES.en;
  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = -1;

  for (const voice of voices) {
    const s = scoreVoice(voice, targetLangs);
    if (s > bestScore) {
      bestScore = s;
      bestVoice = voice;
    }
  }

  // Do NOT silently fall back to English when a regional language voice is missing;
  // callers handle missing voices with an explicit fallback message.
  return bestVoice;
}

let cachedVoices: SpeechSynthesisVoice[] = [];

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  cachedVoices = window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    cachedVoices = window.speechSynthesis.getVoices();
  });
}

function getVoicesSync(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  const immediate = window.speechSynthesis.getVoices();
  if (immediate.length > 0) {
    cachedVoices = immediate;
    return immediate;
  }
  return cachedVoices;
}

export interface SpeakResult {
  voiceName: string | null;
  spokenLang: UILanguage;
  voiceUnavailable: boolean;
  fallbackMessage?: string;
}

export function speakInFemaleVoice(
  text: string,
  uiLang: UILanguage,
  onEnd?: () => void
): SpeakResult {
  const targetLang = detectSpeechLanguage(text, uiLang);

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return {
      voiceName: null,
      spokenLang: targetLang,
      voiceUnavailable: true,
      fallbackMessage: 'Text-to-speech is not supported in this browser.',
    };
  }

  if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
    window.speechSynthesis.cancel();
  }

  const voices = getVoicesSync();
  const chosen = selectFemaleVoice(voices, targetLang);

  // If browser reports available voices and none match the target language,
  // inform the user clearly instead of silently speaking English.
  if (voices.length > 0 && !chosen) {
    onEnd?.();
    const langLabel = LANGUAGE_DISPLAY_NAMES[targetLang] || targetLang;
    return {
      voiceName: null,
      spokenLang: targetLang,
      voiceUnavailable: true,
      fallbackMessage: `No ${langLabel} voice is available in your browser/OS. Please install a ${langLabel} speech voice or read the ${langLabel} text on screen.`,
    };
  }

  const spokenText = cleanTextForSpeech(text);
  const utterance = new SpeechSynthesisUtterance(spokenText);
  utterance.lang = chosen?.lang || LANG_CODES[targetLang][0];
  if (chosen) {
    utterance.voice = chosen;
  }
  // Warm female tone at crisp natural speed for instant response
  utterance.pitch = 1.15;
  utterance.rate = 1.02;
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  window.speechSynthesis.speak(utterance);
  return {
    voiceName: chosen?.name ?? null,
    spokenLang: targetLang,
    voiceUnavailable: false,
  };
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
