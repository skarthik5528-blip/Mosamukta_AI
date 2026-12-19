import type { UILanguage } from '../types/analysis';

const LANG_CODES: Record<UILanguage, string[]> = {
  en: ['en-IN', 'en-GB', 'en-US', 'en'],
  kn: ['kn-IN', 'kn'],
  hi: ['hi-IN', 'hi'],
  te: ['te-IN', 'te'],
  ta: ['ta-IN', 'ta'],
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

  // Fallback to an English-India female voice if regional voice isn't installed on OS
  if (!bestVoice && uiLang !== 'en') {
    for (const voice of voices) {
      const s = scoreVoice(voice, LANG_CODES.en);
      if (s > bestScore) {
        bestScore = s;
        bestVoice = voice;
      }
    }
  }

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

export function speakInFemaleVoice(
  text: string,
  uiLang: UILanguage,
  onEnd?: () => void
): { voiceName: string | null } {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return { voiceName: null };
  }

  if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
    window.speechSynthesis.cancel();
  }
  const voices = getVoicesSync();
  const chosen = selectFemaleVoice(voices, uiLang);

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = LANG_CODES[uiLang][0];
  if (chosen) {
    utterance.voice = chosen;
  }
  // Warm female tone at crisp natural speed for instant response
  utterance.pitch = 1.15;
  utterance.rate = 1.02;
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  window.speechSynthesis.speak(utterance);
  return { voiceName: chosen?.name ?? null };
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
