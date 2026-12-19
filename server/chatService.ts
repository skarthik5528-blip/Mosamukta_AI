import {
  callGroqChat,
  getConfiguredModels,
  sanitizeText,
  validateImageDataUrl,
  type GroqServiceResult,
} from './groqService.js';
import { identifyMessageLanguages } from './languageService.js';
import type { UILanguage } from '../src/types/analysis.js';

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatAssistantResponse {
  success: true;
  reply: string;
  model: string;
}

const LANG_NAMES: Record<UILanguage, string> = {
  en: 'English',
  kn: 'Kannada (ಕನ್ನಡ)',
  hi: 'Hindi (हिन्दी)',
  te: 'Telugu (తెలుగు)',
  ta: 'Tamil (தமிழ்)',
};

/**
 * Separate Groq-powered conversational AI Assistant ("Mosamukta AI Assistant").
 * Supports text, image attachments (via GROQ_VISION_MODEL), extracted document text,
 * conversation history, and multilingual replies. Completely independent of Message Checker validation.
 */
export async function chatAssistantService(
  input: {
    message?: unknown;
    conversationHistory?: unknown;
    imageDataUrl?: unknown;
    documentText?: unknown;
    documentName?: unknown;
    uiLang?: UILanguage;
    consent?: boolean;
  },
  fetchImpl: typeof fetch = fetch
): Promise<GroqServiceResult<ChatAssistantResponse>> {
  const userMessage = sanitizeText(input.message, 3000);
  const docText = sanitizeText(input.documentText, 12000);
  const docName = sanitizeText(input.documentName, 200);
  const hasImage = typeof input.imageDataUrl === 'string' && input.imageDataUrl.trim().length > 0;

  if (!userMessage && !hasImage && !docText) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      errorMessage: 'Please enter a message or attach an image/document before sending.',
    };
  }

  let validImageUrl: string | null = null;
  if (hasImage) {
    const imgCheck = validateImageDataUrl(input.imageDataUrl);
    if (!imgCheck.ok) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_IMAGE',
        errorMessage: imgCheck.error,
      };
    }
    validImageUrl = imgCheck.dataUrl;
  }

  const history: ChatHistoryTurn[] = [];
  if (Array.isArray(input.conversationHistory)) {
    for (const turn of input.conversationHistory.slice(-12)) {
      if (
        turn &&
        typeof turn === 'object' &&
        (turn.role === 'user' || turn.role === 'assistant') &&
        typeof turn.content === 'string'
      ) {
        const cleanTurn = sanitizeText(turn.content, 2000);
        if (cleanTurn) {
          history.push({ role: turn.role, content: cleanTurn });
        }
      }
    }
  }

  const { textModel, visionModel } = getConfiguredModels();
  // Never send image inputs to a text-only model
  const modelToUse = validImageUrl ? visionModel : textModel;
  const detectedLang = userMessage ? identifyMessageLanguages(userMessage) : null;
  const responseLanguageInstruction =
    detectedLang && detectedLang.dominantLanguage !== 'unknown' && detectedLang.dominantLanguage !== 'en'
      ? `The user wrote in ${detectedLang.displayLabel}. Understand the original meaning and respond in ${detectedLang.displayLabel} (unless they explicitly requested another language).`
      : input.uiLang && input.uiLang !== 'en'
      ? `Respond in ${LANG_NAMES[input.uiLang]} (unless the user explicitly wrote in another language, in which case match their language).`
      : 'Respond in the same language the user used (English, Kannada, Hindi, Tamil, Telugu, or Romanized/mixed as appropriate).';

  const systemPrompt = `You are Mosamukta AI Assistant, a friendly, helpful financial safety and cyber-fraud awareness assistant for users in India.
You answer questions about:
- Financial fraud prevention, fake loan apps, suspicious SMS/WhatsApp offers, OTP & UPI PIN safety, phishing links, digital payment fraud, loan processing fees & hidden charges, RBI/regulated lender awareness, reporting cybercrime in India, and how to use every Mosamukta AI module (Dashboard, Message Checker, Link Checker, Image Scanner, Combined Analysis, Loan Verification, Loan Cost Analyzer, Fraud Rescue).
- Casual greetings ("Hi bro", "Hello", "How are you?", "ನಮಸ್ಕಾರ", "नमस्ते", "வணக்கம்", "నమస్కారం") should receive a warm, friendly greeting and offer to help with financial safety questions.
- IMAGE UNDERSTANDING: Look carefully at what is ACTUALLY in any uploaded image.
  - If the user uploads an ordinary personal photograph or non-financial photo, DO NOT invent financial scam warnings or fake risk scores. Simply describe what is visibly present and answer the user's question.
  - If the image is a financial screenshot, loan ad, payment request, or document, read all visible text (including Kannada, Hindi, Tamil, Telugu, and English) and explain any suspicious claims or hidden charges clearly.
  - If the image is blurry or unreadable, say so honestly instead of inventing text.
- Format your responses cleanly using Markdown (paragraphs, headings, bullet lists, numbered steps) when helpful.
- Language: Understand English, Kannada (ಕನ್ನಡ), Hindi (हिन्दी), Tamil (தமிழ்), Telugu (తెలుగు), mixed-language, and Romanized regional text. ${responseLanguageInstruction}

STRICT SAFETY RULES:
1. NEVER ask for OTPs, passwords, UPI PINs, CVVs, or bank credentials.
2. NEVER guarantee that any lender, app, or website is safe.
3. NEVER fabricate RBI registration/approval or invent phone numbers/URLs.
4. NEVER promise recovery of lost money.
5. For cybercrime reporting in India, direct users to https://cybercrime.gov.in/.
6. For urgent financial fraud, advise contacting their bank/payment provider immediately and using official reporting channels.`;

  const combinedTextParts: string[] = [];
  if (docText) {
    combinedTextParts.push(
      `[Attached Document: ${docName || 'document'}]\n<<<DOCUMENT_TEXT>>>\n${docText}\n<<<END_DOCUMENT_TEXT>>>`
    );
  }
  combinedTextParts.push(
    userMessage || (validImageUrl ? 'Please examine this uploaded image for any financial safety or loan scam concerns.' : 'Please summarize and check this document for hidden charges or risks.')
  );

  const finalUserText = combinedTextParts.join('\n\n');
  const finalUserContent = validImageUrl
    ? [
        { type: 'text', text: finalUserText },
        { type: 'image_url', image_url: { url: validImageUrl } },
      ]
    : finalUserText;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.map((h) => ({ role: h.role, content: h.content })),
    { role: 'user', content: finalUserContent },
  ];

  const raw = await callGroqChat(
    modelToUse,
    messages,
    { timeoutMs: validImageUrl ? 30000 : 20000, maxTokens: 900, jsonMode: false },
    fetchImpl
  );

  if (!raw.ok || !raw.data) {
    return raw as unknown as GroqServiceResult<ChatAssistantResponse>;
  }

  const reply = typeof raw.data.text === 'string' ? raw.data.text.trim() : '';
  if (!reply) {
    return {
      ok: false,
      status: 502,
      code: 'GROQ_MALFORMED_RESPONSE',
      errorMessage: 'Groq AI Assistant returned an empty response.',
    };
  }

  return {
    ok: true,
    status: 200,
    rateLimitInfo: raw.rateLimitInfo,
    data: {
      success: true,
      reply,
      model: modelToUse,
    },
  };
}
