export type LanguageCode =
  | 'en'
  | 'kn'
  | 'hi'
  | 'ta'
  | 'te'
  | 'romanized_kn'
  | 'romanized_hi'
  | 'romanized_ta'
  | 'romanized_te'
  | 'mixed'
  | 'unknown';

export interface LanguageDetectionSummary {
  dominantLanguage: LanguageCode;
  detectedLanguages: string[];
  isMixed: boolean;
  isRomanized: boolean;
  displayLabel: string;
}

const KANNADA_RX = /[\u0C80-\u0CFF]/g;
const DEVANAGARI_RX = /[\u0900-\u097F]/g;
const TAMIL_RX = /[\u0B80-\u0BFF]/g;
const TELUGU_RX = /[\u0C00-\u0C7F]/g;
const LATIN_RX = /[A-Za-z]/g;

const ROMANIZED_CUES: Record<'kn' | 'hi' | 'ta' | 'te', string[]> = {
  kn: [
    'namaskara', 'sala', 'saala', 'beku', 'madi', 'maadi', 'modalu', 'nimma',
    'hana', 'pavati', 'pavatisi', 'takshana', 'kalisiri', 'andre', 'koduthe',
    'kodi', 'manjooragide', 'khate', 'padeyiri', 'hegide',
  ],
  hi: [
    'namaste', 'turant', 'milega', 'pehle', 'pahle', 'jama', 'karo', 'kijiye',
    'aapka', 'apka', 'paisa', 'paise', 'khata', 'abhi', 'bhejo', 'bharo',
    'chahiye', 'manjoor', 'rin', 'byaj', 'shulk', 'jaldi',
  ],
  ta: [
    'vanakkam', 'kadan', 'panam', 'udane', 'udanadi', 'kattavum', 'anuppavum',
    'ungal', 'vendum', 'seyyavum', 'mudhalil', 'kattanam', 'anumathi', 'anumathikkapattullathu',
    'kidaikkum', 'seluthavum', 'vaippu', 'kanakku',
  ],
  te: [
    'namaskaram', 'runam', 'kavali', 'kaavali', 'ante', 'munduga', 'cheyyandi',
    'cheyandi', 'dabbu', 'ventane', 'mee', 'pampandi', 'manjuraindi',
    'chellinchandi', 'kattandi', 'teesukondi', 'ivvandi', 'khata',
  ],
};

function countRx(text: string, rx: RegExp): number {
  const m = text.match(rx);
  return m ? m.length : 0;
}

export function identifyMessageLanguages(rawText: string): LanguageDetectionSummary {
  const stripped = rawText.replace(/https?:\/\/\S+/gi, ' ').trim();
  const kn = countRx(stripped, KANNADA_RX);
  const hi = countRx(stripped, DEVANAGARI_RX);
  const ta = countRx(stripped, TAMIL_RX);
  const te = countRx(stripped, TELUGU_RX);
  const lat = countRx(stripped, LATIN_RX);
  const total = kn + hi + ta + te + lat;

  if (total < 2) {
    return {
      dominantLanguage: 'unknown',
      detectedLanguages: [],
      isMixed: false,
      isRomanized: false,
      displayLabel: 'Unknown',
    };
  }

  const scripts: Array<{ code: 'kn' | 'hi' | 'ta' | 'te' | 'en'; name: string; count: number }> = [
    { code: 'kn', name: 'Kannada', count: kn },
    { code: 'hi', name: 'Hindi', count: hi },
    { code: 'ta', name: 'Tamil', count: ta },
    { code: 'te', name: 'Telugu', count: te },
    { code: 'en', name: 'English', count: lat },
  ];

  const activeScripts = scripts.filter((s) => s.count >= 2 && s.count / total >= 0.08);
  const indicScripts = activeScripts.filter((s) => s.code !== 'en');

  // Mixed Indic + English or multi-Indic script
  if (indicScripts.length >= 1 && activeScripts.length >= 2) {
    const sorted = [...activeScripts].sort((a, b) => b.count - a.count);
    return {
      dominantLanguage: 'mixed',
      detectedLanguages: sorted.map((s) => s.name),
      isMixed: true,
      isRomanized: false,
      displayLabel: `Mixed (${sorted.map((s) => s.name).join(' + ')})`,
    };
  }

  if (indicScripts.length === 1) {
    const dom = indicScripts[0];
    return {
      dominantLanguage: dom.code,
      detectedLanguages: [dom.name],
      isMixed: false,
      isRomanized: false,
      displayLabel: dom.name,
    };
  }

  // Latin script: check for Romanized Kannada, Hindi, Tamil, Telugu
  const words = stripped
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const wordSet = new Set(words);

  const romScores: Array<{ code: 'kn' | 'hi' | 'ta' | 'te'; name: string; hits: number }> = [
    { code: 'kn', name: 'Romanized Kannada', hits: ROMANIZED_CUES.kn.filter((w) => wordSet.has(w)).length },
    { code: 'hi', name: 'Romanized Hindi', hits: ROMANIZED_CUES.hi.filter((w) => wordSet.has(w)).length },
    { code: 'ta', name: 'Romanized Tamil', hits: ROMANIZED_CUES.ta.filter((w) => wordSet.has(w)).length },
    { code: 'te', name: 'Romanized Telugu', hits: ROMANIZED_CUES.te.filter((w) => wordSet.has(w)).length },
  ];

  const bestRom = romScores.sort((a, b) => b.hits - a.hits)[0];
  if (bestRom.hits >= 2) {
    const hasEnglish = words.some((w) =>
      ['loan', 'approved', 'processing', 'fee', 'otp', 'bank', 'account', 'link', 'verify', 'emi', 'upi'].includes(w)
    );
    return {
      dominantLanguage: hasEnglish ? 'mixed' : (`romanized_${bestRom.code}` as LanguageCode),
      detectedLanguages: hasEnglish ? [bestRom.name, 'English'] : [bestRom.name],
      isMixed: hasEnglish,
      isRomanized: true,
      displayLabel: hasEnglish ? `Mixed (${bestRom.name} + English)` : bestRom.name,
    };
  }

  if (bestRom.hits === 1 && words.length <= 5) {
    return {
      dominantLanguage: `romanized_${bestRom.code}` as LanguageCode,
      detectedLanguages: [bestRom.name],
      isMixed: false,
      isRomanized: true,
      displayLabel: bestRom.name,
    };
  }

  return {
    dominantLanguage: 'en',
    detectedLanguages: ['English'],
    isMixed: false,
    isRomanized: false,
    displayLabel: 'English',
  };
}
