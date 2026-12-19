import { describe, expect, it, vi } from 'vitest';
import {
  create256TestPngDataUrl,
  imageAnalysisService,
  validateImageDataUrl,
} from '../../server/groqService';
import { identifyMessageLanguages } from '../../server/languageService';
import { extractDocumentText } from '../services/documentExtractor';

describe('Multilingual Language Identification (EN, KN, HI, TA, TE, Mixed, Romanized)', () => {
  it('accurately identifies native scripts without confusing Kannada/Hindi or Tamil/Telugu', () => {
    expect(identifyMessageLanguages('ನಮಸ್ಕಾರ, ನಿಮ್ಮ ಸಾಲ ಮಂಜೂರಾಗಿದೆ.').dominantLanguage).toBe('kn');
    expect(identifyMessageLanguages('नमस्ते, आपका लोन मंजूर हो गया है।').dominantLanguage).toBe('hi');
    expect(identifyMessageLanguages('வணக்கம், உங்கள் கடன் அனுமதிக்கப்பட்டுள்ளது.').dominantLanguage).toBe('ta');
    expect(identifyMessageLanguages('నమస్కారం, మీ రుణం మంజూరైంది.').dominantLanguage).toBe('te');
    expect(identifyMessageLanguages('Hello, your loan application is approved.').dominantLanguage).toBe('en');
  });

  it('detects mixed-language and Romanized regional-language messages', () => {
    const mixedKn = identifyMessageLanguages('ನಿಮ್ಮ loan approved! Pay Rs 1500 processing fee.');
    expect(mixedKn.isMixed).toBe(true);
    expect(mixedKn.detectedLanguages).toContain('Kannada');
    expect(mixedKn.detectedLanguages).toContain('English');

    const romTa = identifyMessageLanguages('Vanakkam, ungal kadan anumathi, mudhalil panam kattavum.');
    expect(romTa.isRomanized).toBe(true);
    expect(romTa.dominantLanguage).toBe('romanized_ta');

    const romTe = identifyMessageLanguages('Meeku runam kavali ante munduga dabbu chellinchandi.');
    expect(romTe.isRomanized).toBe(true);
    expect(romTe.dominantLanguage).toBe('romanized_te');
  });
});

describe('Image Dimension Validation & Image-Category Classification', () => {
  it('rejects images smaller than 32x32 and corrupted PNG data', () => {
    // 1x1 PNG
    const tiny1x1 =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const tinyRes = validateImageDataUrl(tiny1x1);
    expect(tinyRes.ok).toBe(false);
    if (!tinyRes.ok) expect(tinyRes.error).toContain('32x32');

    const corruptRes = validateImageDataUrl('data:image/png;base64,AAAAAAAAAAAAAAAAAAAAAAAAAAAA');
    expect(corruptRes.ok).toBe(false);
  });

  it('does NOT classify an ordinary personal photograph as a scam or invent risk scores', async () => {
    const prevKey = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = 'gsk_valid_test';

    const validPng = create256TestPngDataUrl();
    const personalPhotoFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                image_category: 'PERSONAL_PHOTOGRAPH',
                risk_level: 'HIGH', // Even if raw output tried to set HIGH, service must sanitize non-financial
                risk_score: 75,
                extracted_text: '',
                language: 'N/A',
                image_description: 'Outdoor family photograph in a park.',
                detected_threats: ['Fake warning'],
                suspicious_elements: [],
                explanation: '',
                recommended_actions: [],
                limitations: [],
              }),
            },
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const res = await imageAnalysisService(
      { imageDataUrl: validPng, uiLang: 'en' },
      personalPhotoFetch
    );
    expect(res.ok).toBe(true);
    expect(res.data?.image_category).toBe('PERSONAL_PHOTOGRAPH');
    expect(res.data?.is_financial_relevant).toBe(false);
    expect(res.data?.risk_level).toBe('UNKNOWN');
    expect(res.data?.risk_score).toBe(0);
    expect(res.data?.detected_threats).toEqual([]);
    expect(res.data?.explanation).toContain('does not appear to contain financial or scam-related content');

    if (prevKey !== undefined) process.env.GROQ_API_KEY = prevKey;
    else delete process.env.GROQ_API_KEY;
  });

  it('handles blurry/UNCLEAR images without inventing text or risk scores', async () => {
    const prevKey = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = 'gsk_valid_test';

    const validPng = create256TestPngDataUrl();
    const unclearFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                image_category: 'UNCLEAR',
                image_description: 'Very blurry screenshot.',
              }),
            },
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const res = await imageAnalysisService({ imageDataUrl: validPng, uiLang: 'en' }, unclearFetch);
    expect(res.ok).toBe(true);
    expect(res.data?.image_category).toBe('UNCLEAR');
    expect(res.data?.is_financial_relevant).toBe(false);
    expect(res.data?.risk_level).toBe('UNKNOWN');
    expect(res.data?.risk_score).toBe(0);

    if (prevKey !== undefined) process.env.GROQ_API_KEY = prevKey;
    else delete process.env.GROQ_API_KEY;
  });
});

describe('Document Regional Unicode Preservation', () => {
  it('preserves Kannada, Hindi, Tamil, and Telugu Unicode characters in TXT extraction', async () => {
    const regionalContent =
      'ಸಾಲದ ಶುಲ್ಕ ₹2000 | प्रोसेसिंग फीस | கடன் கட்டணம் | ప్రాసెసింగ్ ఫీజు';
    const file = new File([regionalContent], 'regional-loan.txt', { type: 'text/plain' });
    const extracted = await extractDocumentText(file, 'ta');
    expect(extracted.extractedText).toContain('ಸಾಲದ ಶುಲ್ಕ');
    expect(extracted.extractedText).toContain('प्रोसेसिंग फीस');
    expect(extracted.extractedText).toContain('கடன் கட்டணம்');
    expect(extracted.extractedText).toContain('ప్రాసెసింగ్ ఫీజు');
  });
});
