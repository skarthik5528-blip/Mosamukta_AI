import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  detectSpeechLanguage,
  selectFemaleVoice,
  speakInFemaleVoice,
} from '../services/voiceService';

function mockVoice(name: string, lang: string): SpeechSynthesisVoice {
  return {
    name,
    lang,
    default: false,
    localService: true,
    voiceURI: name,
  };
}

describe('Multilingual Female Voice Selection Service', () => {
  const sampleVoices: SpeechSynthesisVoice[] = [
    mockVoice('Microsoft Ravi - English (India)', 'en-IN'),
    mockVoice('Microsoft Neerja Online (Natural) - English (India)', 'en-IN'),
    mockVoice('Microsoft Madhur Online (Natural) - Hindi (India)', 'hi-IN'),
    mockVoice('Microsoft Swara Online (Natural) - Hindi (India)', 'hi-IN'),
    mockVoice('Microsoft Gagan Online (Natural) - Kannada (India)', 'kn-IN'),
    mockVoice('Microsoft Sapna Online (Natural) - Kannada (India)', 'kn-IN'),
    mockVoice('Microsoft Mohan Online (Natural) - Telugu (India)', 'te-IN'),
    mockVoice('Microsoft Shruti Online (Natural) - Telugu (India)', 'te-IN'),
    mockVoice('Microsoft Valluvar Online (Natural) - Tamil (India)', 'ta-IN'),
    mockVoice('Microsoft Pallavi Online (Natural) - Tamil (India)', 'ta-IN'),
  ];

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('selects female voices over male voices for English, Kannada, Hindi, Telugu, and Tamil', () => {
    expect(selectFemaleVoice(sampleVoices, 'en')?.name).toContain('Neerja');
    expect(selectFemaleVoice(sampleVoices, 'hi')?.name).toContain('Swara');
    expect(selectFemaleVoice(sampleVoices, 'kn')?.name).toContain('Sapna');
    expect(selectFemaleVoice(sampleVoices, 'te')?.name).toContain('Shruti');
    expect(selectFemaleVoice(sampleVoices, 'ta')?.name).toContain('Pallavi');
  });

  it('returns null instead of silently falling back to English when a regional voice is missing', () => {
    const englishOnly = [mockVoice('Microsoft Neerja - English (India)', 'en-IN')];
    expect(selectFemaleVoice(englishOnly, 'hi')).toBeNull();
    expect(selectFemaleVoice(englishOnly, 'te')).toBeNull();
    expect(selectFemaleVoice(englishOnly, 'kn')).toBeNull();
    expect(selectFemaleVoice(englishOnly, 'ta')).toBeNull();
  });

  it('detects Hindi, Telugu, Kannada, and Tamil scripts and preserves preferredLang for English', () => {
    expect(detectSpeechLanguage('नमस्ते, यह लोन फर्जी हो सकता है।', 'en')).toBe('hi');
    expect(detectSpeechLanguage('నమస్కారం, మీ లోన్ ఆఫర్ అనుమానాస్పదంగా ఉంది.', 'en')).toBe('te');
    expect(detectSpeechLanguage('ನಮಸ್ಕಾರ, ಇದು ನಕಲಿ ಸಾಲದ ಸಂದೇಶವಾಗಿದೆ.', 'en')).toBe('kn');
    expect(detectSpeechLanguage('வணக்கம், இது போலி கடன் செய்தியாக இருக்கலாம்.', 'en')).toBe('ta');
    expect(detectSpeechLanguage('Never share your OTP with anyone.', 'en')).toBe('en');
  });

  it('speaks in the matching language voice when switching languages and reports fallback when missing', () => {
    const spokenUtterances: Array<{ lang: string; voiceName?: string; text: string }> = [];
    class MockUtterance {
      text: string;
      lang = '';
      voice: SpeechSynthesisVoice | null = null;
      pitch = 1;
      rate = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }

    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    vi.stubGlobal('speechSynthesis', {
      speaking: false,
      pending: false,
      cancel: vi.fn(),
      getVoices: () => sampleVoices,
      addEventListener: vi.fn(),
      speak: (u: MockUtterance) => {
        spokenUtterances.push({ lang: u.lang, voiceName: u.voice?.name, text: u.text });
      },
    });

    const hiRes = speakInFemaleVoice('कृपया अपना ओटीपी किसी को न बताएं।', 'en');
    expect(hiRes.voiceUnavailable).toBe(false);
    expect(hiRes.spokenLang).toBe('hi');
    expect(hiRes.voiceName).toContain('Swara');

    const teRes = speakInFemaleVoice('దయచేసి మీ OTP ఎవరికీ చెప్పకండి.', 'hi');
    expect(teRes.voiceUnavailable).toBe(false);
    expect(teRes.spokenLang).toBe('te');
    expect(teRes.voiceName).toContain('Shruti');

    const enRes = speakInFemaleVoice('Never pay upfront processing fees.', 'en');
    expect(enRes.voiceUnavailable).toBe(false);
    expect(enRes.spokenLang).toBe('en');
    expect(enRes.voiceName).toContain('Neerja');

    expect(spokenUtterances.map((u) => u.lang)).toEqual(['hi-IN', 'te-IN', 'en-IN']);

    // Now test unavailable regional voice -> explicit fallback message, no English speech
    vi.stubGlobal('speechSynthesis', {
      speaking: false,
      pending: false,
      cancel: vi.fn(),
      getVoices: () => [mockVoice('Microsoft Neerja - English (India)', 'en-IN')],
      addEventListener: vi.fn(),
      speak: vi.fn(),
    });
    const missingTe = speakInFemaleVoice('దయచేసి జాగ్రత్తగా ఉండండి.', 'te');
    expect(missingTe.voiceUnavailable).toBe(true);
    expect(missingTe.fallbackMessage).toContain('Telugu');
  });
});
