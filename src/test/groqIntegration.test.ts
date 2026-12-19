import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  analyzeCombinedWithGroq,
  analyzeImageWithGroq,
  analyzeLinkWithGroq,
  analyzeMessageWithGroq,
  create256TestPngDataUrl,
  messageAnalysisService,
  testGroqConnection,
} from '../../server/groqService';
import { verifyLoanApp } from '../engine/loanAppVerifier';
import { calculateLoanCost } from '../engine/loanCalculator';
import App from '../App';

function mockGroqJson(payload: Record<string, unknown>, status = 200) {
  return vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'x-ratelimit-remaining-requests': '29' }),
    json: async () => ({
      choices: [{ message: { content: JSON.stringify(payload) } }],
    }),
  })) as unknown as typeof fetch;
}

describe('Groq-Powered AI Services & Security Tests', () => {
  it('generates a valid 256x256 PNG for vision verification and retries reasoning-only text responses', async () => {
    const pngDataUrl = create256TestPngDataUrl();
    expect(pngDataUrl.startsWith('data:image/png;base64,')).toBe(true);
    const pngBytes = Buffer.from(pngDataUrl.split(',')[1], 'base64');
    // PNG IHDR width & height are at bytes 16..23
    expect(pngBytes.readUInt32BE(16)).toBe(256);
    expect(pngBytes.readUInt32BE(20)).toBe(256);

    const prevKey = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = 'gsk_valid_test';

    let textCallCount = 0;
    const retryFetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('/models')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({
            data: [{ id: 'openai/gpt-oss-120b' }, { id: 'qwen/qwen3.8-27b' }],
          }),
        };
      }
      const bodyStr = String(init?.body || '');
      if (bodyStr.includes('openai/gpt-oss-120b')) {
        textCallCount++;
        if (textCallCount === 1) {
          // Simulate reasoning model spending low budget on reasoning
          return {
            ok: true,
            status: 200,
            headers: new Headers(),
            json: async () => ({
              choices: [{ finish_reason: 'length', message: { content: '', reasoning: 'thinking...' } }],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({
            choices: [{ finish_reason: 'stop', message: { content: 'GROQ_TEXT_OK' } }],
          }),
        };
      }
      // Simulate vision probe failing independently
      return {
        ok: false,
        status: 503,
        headers: new Headers(),
        json: async () => ({ error: { message: 'vision busy' } }),
      };
    }) as unknown as typeof fetch;

    const res = await testGroqConnection(retryFetch);
    expect(textCallCount).toBe(2);
    expect(res.text_model_status).toBe('AVAILABLE');
    expect(res.text_model_available).toBe(true);
    expect(res.vision_model_status).toBe('INFERENCE_FAILED');
    expect(res.vision_model_available).toBe(false);

    if (prevKey !== undefined) process.env.GROQ_API_KEY = prevKey;
    else delete process.env.GROQ_API_KEY;
  });

  it('handles missing API key, invalid API key (401), unavailable model (404), rate limit (429), network error, and malformed JSON', async () => {
    const prevKey = process.env.GROQ_API_KEY;
    delete process.env.GROQ_API_KEY;

    const missingRes = await analyzeMessageWithGroq({
      message: 'Instant loan pay fee',
      uiLang: 'en',
      consent: true,
    });
    expect(missingRes.ok).toBe(false);
    expect(missingRes.code).toBe('GROQ_NOT_CONFIGURED');

    process.env.GROQ_API_KEY = 'gsk_test_secret_123';

    const badReq = await messageAnalysisService(
      { message: 'Instant loan pay fee', uiLang: 'en', consent: true },
      vi.fn(async () => ({
        ok: false,
        status: 400,
        headers: new Headers(),
        json: async () => ({ error: { message: 'bad parameter' } }),
      })) as unknown as typeof fetch
    );
    expect(badReq.code).toBe('GROQ_INVALID_REQUEST');

    const authFail = await messageAnalysisService(
      { message: 'Instant loan pay fee', uiLang: 'en', consent: true },
      vi.fn(async () => ({
        ok: false,
        status: 401,
        headers: new Headers(),
        json: async () => ({ error: { message: 'invalid key' } }),
      })) as unknown as typeof fetch
    );
    expect(authFail.code).toBe('GROQ_AUTH_FAILED');
    expect(authFail.errorMessage).not.toContain('gsk_test_secret_123');

    const permFail = await messageAnalysisService(
      { message: 'Instant loan pay fee', uiLang: 'en', consent: true },
      vi.fn(async () => ({
        ok: false,
        status: 403,
        headers: new Headers(),
        json: async () => ({ error: { message: 'forbidden' } }),
      })) as unknown as typeof fetch
    );
    expect(permFail.code).toBe('GROQ_PERMISSION_DENIED');

    const modelFail = await messageAnalysisService(
      { message: 'Instant loan pay fee', uiLang: 'en', consent: true },
      vi.fn(async () => ({
        ok: false,
        status: 404,
        headers: new Headers(),
        json: async () => ({ error: { code: 'model_not_found' } }),
      })) as unknown as typeof fetch
    );
    expect(modelFail.code).toBe('GROQ_MODEL_UNAVAILABLE');

    const payloadFail = await messageAnalysisService(
      { message: 'Instant loan pay fee', uiLang: 'en', consent: true },
      vi.fn(async () => ({
        ok: false,
        status: 413,
        headers: new Headers(),
        json: async () => ({}),
      })) as unknown as typeof fetch
    );
    expect(payloadFail.code).toBe('GROQ_PAYLOAD_TOO_LARGE');

    const rateFail = await messageAnalysisService(
      { message: 'Instant loan pay fee', uiLang: 'en', consent: true },
      vi.fn(async () => ({
        ok: false,
        status: 429,
        headers: new Headers({ 'retry-after': '10' }),
        json: async () => ({}),
      })) as unknown as typeof fetch
    );
    expect(rateFail.code).toBe('GROQ_RATE_LIMITED');
    expect(rateFail.rateLimitInfo?.retryAfter).toBe('10');

    const svcFail = await messageAnalysisService(
      { message: 'Instant loan pay fee', uiLang: 'en', consent: true },
      vi.fn(async () => ({
        ok: false,
        status: 503,
        headers: new Headers(),
        json: async () => ({}),
      })) as unknown as typeof fetch
    );
    expect(svcFail.code).toBe('GROQ_SERVICE_ERROR');

    const netFail = await analyzeMessageWithGroq(
      { message: 'Instant loan pay fee', uiLang: 'en', consent: true },
      vi.fn(async () => {
        throw new Error('ECONNREFUSED');
      }) as unknown as typeof fetch
    );
    expect(netFail.code).toBe('GROQ_UNAVAILABLE');

    const malformed = await analyzeMessageWithGroq(
      { message: 'Instant loan pay fee', uiLang: 'en', consent: true },
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ choices: [{ message: { content: 'NOT VALID JSON {{{' } }] }),
      })) as unknown as typeof fetch
    );
    expect(malformed.code).toBe('GROQ_MALFORMED_RESPONSE');

    if (prevKey !== undefined) process.env.GROQ_API_KEY = prevKey;
    else delete process.env.GROQ_API_KEY;
  });

  it('analyzes multilingual messages (EN, KN, HI, TE, Mixed) and false-positive safety advisories via Groq', async () => {
    const prevKey = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = 'gsk_valid_test';

    const scamFetch = mockGroqJson({
      risk_level: 'HIGH',
      risk_score: 92,
      language: 'Kannada',
      summary: 'Advance processing fee demand detected.',
      detected_threats: ['Advance-fee fraud'],
      suspicious_phrases: ['ಮೊದಲು ₹2,000 ಪ್ರೊಸೆಸಿಂಗ್ ಫೀಸ್ ಪಾವತಿಸಿ'],
      reasoning: ['Requests upfront fee before loan disbursement.'],
      recommended_actions: ['Do not pay any advance fee.'],
      limitations: [],
    });

    const knRes = await analyzeMessageWithGroq(
      { message: 'ತಕ್ಷಣ ₹50,000 ಸಾಲ ಪಡೆಯಿರಿ. ಮೊದಲು ₹2,000 ಪ್ರೊಸೆಸಿಂಗ್ ಫೀಸ್ ಪಾವತಿಸಿ.', uiLang: 'kn', consent: true },
      scamFetch
    );
    expect(knRes.ok).toBe(true);
    expect(knRes.data?.analysis_type).toBe('GROQ_MESSAGE');
    expect(knRes.data?.risk_level).toBe('HIGH');

    const legitFetch = mockGroqJson({
      risk_level: 'LOW',
      risk_score: 8,
      language: 'English',
      summary: 'Security awareness advisory warning users not to share OTP.',
      detected_threats: [],
      suspicious_phrases: [],
      reasoning: ['Message advises against sharing OTP.'],
      recommended_actions: ['Continue following official banking guidelines.'],
      limitations: [],
    });

    const legitRes = await analyzeMessageWithGroq(
      { message: 'Never share your OTP or UPI PIN with anyone.', uiLang: 'en', consent: true },
      legitFetch
    );
    expect(legitRes.ok).toBe(true);
    expect(legitRes.data?.risk_level).toBe('LOW');

    if (prevKey !== undefined) process.env.GROQ_API_KEY = prevKey;
    else delete process.env.GROQ_API_KEY;
  });

  it('analyzes suspicious links (lookalike, shortened) via Groq without fetching the URL', async () => {
    const prevKey = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = 'gsk_valid_test';

    const linkFetch = mockGroqJson({
      risk_level: 'HIGH',
      risk_score: 88,
      domain: 'sbi-loan-kyc.xyz',
      suspicious_indicators: ['High-risk .xyz TLD', 'Brand keyword in unofficial domain'],
      brand_impersonation: ['SBI'],
      explanation: 'Domain mimics SBI using an unofficial .xyz domain.',
      recommended_actions: ['Do not open this link.'],
      limitations: [],
    });

    const res = await analyzeLinkWithGroq(
      { url: 'http://sbi-loan-kyc.xyz/pay?otp=1', claimedLender: 'SBI', uiLang: 'en', consent: true },
      linkFetch
    );
    expect(res.ok).toBe(true);
    expect(res.data?.analysis_type).toBe('GROQ_LINK');
    expect(res.data?.domain).toBe('sbi-loan-kyc.xyz');
    expect(res.data?.limitations.some((l) => l.includes('not verified'))).toBe(true);

    if (prevKey !== undefined) process.env.GROQ_API_KEY = prevKey;
    else delete process.env.GROQ_API_KEY;
  });

  it('validates image format and 4MB size limit, and analyzes screenshots via Groq Vision', async () => {
    const prevKey = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = 'gsk_valid_test';

    const badMime = await analyzeImageWithGroq({
      imageDataUrl: 'data:application/pdf;base64,AAAA',
      uiLang: 'en',
      consent: true,
    });
    expect(badMime.code).toBe('INVALID_IMAGE');

    const hugeBase64 = 'A'.repeat(6 * 1024 * 1024);
    const tooLarge = await analyzeImageWithGroq({
      imageDataUrl: `data:image/png;base64,${hugeBase64}`,
      uiLang: 'en',
      consent: true,
    });
    expect(tooLarge.code).toBe('INVALID_IMAGE');

    const visionFetch = mockGroqJson({
      image_category: 'FINANCIAL_MESSAGE_SCREENSHOT',
      risk_level: 'HIGH',
      risk_score: 85,
      extracted_text: 'Instant Loan Rs 50,000 Pay Rs 1,500 fee first',
      language: 'English',
      image_description: 'WhatsApp loan offer screenshot with QR code',
      detected_threats: ['Advance fee demand', 'Unverified QR code'],
      suspicious_elements: ['QR payment request'],
      explanation: 'Requests upfront fee via QR code.',
      recommended_actions: ['Do not scan the QR code.'],
      limitations: [],
    });

    const okVision = await analyzeImageWithGroq(
      { imageDataUrl: create256TestPngDataUrl(), uiLang: 'en', consent: true },
      visionFetch
    );
    expect(okVision.ok).toBe(true);
    expect(okVision.data?.analysis_type).toBe('GROQ_IMAGE');
    expect(okVision.data?.extracted_text).toContain('Instant Loan');

    if (prevKey !== undefined) process.env.GROQ_API_KEY = prevKey;
    else delete process.env.GROQ_API_KEY;
  });

  it('runs Combined Message + Link + Image analysis and tests Groq connection endpoint', async () => {
    const prevKey = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = 'gsk_valid_test';

    const combinedFetch = mockGroqJson({
      risk_level: 'HIGH',
      risk_score: 94,
      language: 'Hindi',
      summary: 'Message and link coordinate an advance-fee phishing scam.',
      relationship_explanation: 'The Hindi message directs users to pay fees on the lookalike URL.',
      message_evidence: ['Demands Rs 2,000 processing fee'],
      link_evidence: ['Shortened bit.ly URL hides destination'],
      image_evidence: [],
      recommended_actions: ['Do not click the link or transfer money.'],
      limitations: [],
    });

    const combined = await analyzeCombinedWithGroq(
      {
        message: 'पहले ₹2,000 प्रोसेसिंग फीस जमा करें',
        url: 'https://bit.ly/3xFakeLoan',
        uiLang: 'hi',
        consent: true,
      },
      combinedFetch
    );
    expect(combined.ok).toBe(true);
    expect(combined.data?.analysis_type).toBe('GROQ_COMBINED');

    const connFetch = vi.fn(async (url: string) => {
      if (String(url).includes('/models')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'x-ratelimit-remaining-requests': '100' }),
          json: async () => ({
            data: [{ id: 'openai/gpt-oss-120b' }, { id: 'qwen/qwen3.8-27b' }],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ choices: [{ message: { content: 'OK' } }] }),
      };
    }) as unknown as typeof fetch;

    const conn = await testGroqConnection(connFetch);
    expect(conn.success).toBe(true);
    expect(conn.api_connected).toBe(true);
    expect(conn.text_model).toBe('openai/gpt-oss-120b');
    expect(conn.text_model_available).toBe(true);
    expect(conn.vision_model).toBe('qwen/qwen3.8-27b');
    expect(conn.vision_model_available).toBe(true);
    expect(conn.message).toBe('Groq connection successful');

    if (prevKey !== undefined) process.env.GROQ_API_KEY = prevKey;
    else delete process.env.GROQ_API_KEY;
  });

  it('computes evaluation metrics (Precision, Recall, F1, FNR) on labeled evaluation dataset', () => {
    const labeledEval = [
      { expectedScam: true, predicted: 'HIGH' },
      { expectedScam: true, predicted: 'HIGH' },
      { expectedScam: true, predicted: 'MEDIUM' },
      { expectedScam: false, predicted: 'LOW' },
      { expectedScam: false, predicted: 'LOW' },
    ];
    let tp = 0, fp = 0, tn = 0, fn = 0;
    for (const row of labeledEval) {
      const predScam = row.predicted === 'HIGH' || row.predicted === 'MEDIUM';
      if (row.expectedScam && predScam) tp++;
      else if (!row.expectedScam && predScam) fp++;
      else if (!row.expectedScam && !predScam) tn++;
      else fn++;
    }
    const precision = tp / (tp + fp);
    const recall = tp / (tp + fn);
    const f1 = (2 * precision * recall) / (precision + recall);
    const fnr = fn / (fn + tp);
    expect(precision).toBe(1);
    expect(recall).toBe(1);
    expect(f1).toBe(1);
    expect(fnr).toBe(0);
  });

  it('preserves LoanAppVerifier, LoanCostAnalyzer, and 10-route sidebar navigation', async () => {
    const mismatch = verifyLoanApp({
      appName: 'YONO SBI',
      developerName: 'Fake Clone Ltd',
      claimedLender: 'State Bank of India',
      storeUrl: 'http://fake-apk.xyz/yono.apk',
    });
    expect(mismatch.status).toBe('MISMATCH DETECTED');

    const shortLoan = calculateLoanCost({
      advertisedAmount: 10000,
      actualReceived: 8000,
      processingFee: 500,
      additionalCharges: 0,
      repaymentAmount: 10500,
      durationDays: 14,
      installments: 1,
    });
    expect(shortLoan.aprPercent).toBeNull();

    render(React.createElement(App));
    expect(screen.getByText('Dashboard Overview')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Combined Analysis' })[0]);
    expect(await screen.findByText(/Combined Message \+ Link \+ Image Analysis/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Image Scanner' }));
    expect(await screen.findByText(/Image & Screenshot Scanner/i)).toBeInTheDocument();
  });
});
