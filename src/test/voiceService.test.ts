import { describe, expect, it } from 'vitest';
import { selectFemaleVoice } from '../services/voiceService';

function mockVoice(name: string, lang: string): SpeechSynthesisVoice {
  return {
    name,
    lang,
    default: false,
    localService: true,
    voiceURI: name,
  };
}

describe('Female Voice Selection Service', () => {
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

  it('selects female voices over male voices for English, Kannada, Hindi, Telugu, and Tamil', () => {
    expect(selectFemaleVoice(sampleVoices, 'en')?.name).toContain('Neerja');
    expect(selectFemaleVoice(sampleVoices, 'hi')?.name).toContain('Swara');
    expect(selectFemaleVoice(sampleVoices, 'kn')?.name).toContain('Sapna');
    expect(selectFemaleVoice(sampleVoices, 'te')?.name).toContain('Shruti');
    expect(selectFemaleVoice(sampleVoices, 'ta')?.name).toContain('Pallavi');
  });
});
