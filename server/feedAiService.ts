import {
  callGroqChat,
  getConfiguredModels,
  sanitizeText,
  type GroqServiceResult,
} from './groqService.js';
import { identifyMessageLanguages } from './languageService.js';

export interface FeedAiAnalysisResult {
  suggested_category: string;
  warning_signs: string[];
  safety_advice: string[];
  evidence_to_preserve: string[];
  ai_summary: string;
  disclaimer: string;
}

export async function analyzeFeedStoryWithGroq(
  input: {
    title: unknown;
    description: unknown;
    contactMethod?: unknown;
  },
  fetchImpl: typeof fetch = fetch
): Promise<GroqServiceResult<FeedAiAnalysisResult>> {
  const title = sanitizeText(input.title, 200);
  const description = sanitizeText(input.description, 3000);
  const contactMethod = sanitizeText(input.contactMethod, 80);

  if (description.length < 15) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      errorMessage: 'Please describe what happened (at least 15 characters) for AI awareness analysis.',
    };
  }

  const { textModel } = getConfiguredModels();
  const langInfo = identifyMessageLanguages(`${title} ${description}`);

  const systemPrompt = `You are Mosamukta AI, a cyber-fraud awareness assistant.
Analyze the user-submitted fraud experience story below to generate a concise, helpful community awareness summary.
Detected language hint: ${langInfo.displayLabel}.
Rules:
- Clearly treat the story as a user-reported experience, NOT verified fact.
- Do NOT declare any named person or organization guilty of a crime.
- Never promise financial recovery.
- For Indian cybercrime reporting, mention cybercrime.gov.in and helpline 1930.
Respond ONLY with valid JSON:
{
  "suggested_category": "UPI Scams | Loan Scams | Job Scams | Investment Scams | Phishing | Banking Fraud | Social Media Scams | Digital Arrest Scams | Other Cyber Frauds",
  "warning_signs": ["short sign 1", "short sign 2"],
  "safety_advice": ["actionable tip 1", "actionable tip 2"],
  "evidence_to_preserve": ["evidence item 1", "evidence item 2"],
  "ai_summary": "1-2 sentence AI Safety Insight starting with 'Warning signs:'"
}`;

  const raw = await callGroqChat(
    textModel,
    [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `Title: ${title || '(none)'}\nContact Method: ${contactMethod || 'Unknown'}\nStory:\n<<<STORY>>>\n${description}\n<<<END_STORY>>>`,
      },
    ],
    { timeoutMs: 20000, maxTokens: 600, jsonMode: true },
    fetchImpl
  );

  if (!raw.ok || !raw.data) {
    return raw as unknown as GroqServiceResult<FeedAiAnalysisResult>;
  }

  const d = raw.data;
  const toArr = (v: unknown) =>
    Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, 6) : [];

  return {
    ok: true,
    status: 200,
    rateLimitInfo: raw.rateLimitInfo,
    data: {
      suggested_category:
        typeof d.suggested_category === 'string' && d.suggested_category
          ? d.suggested_category
          : 'Other Cyber Frauds',
      warning_signs: toArr(d.warning_signs),
      safety_advice: toArr(d.safety_advice),
      evidence_to_preserve: toArr(d.evidence_to_preserve),
      ai_summary:
        typeof d.ai_summary === 'string'
          ? d.ai_summary
          : 'Warning signs: Verify requests independently before transferring money or sharing credentials.',
      disclaimer:
        'AI Safety Insight is an educational awareness aid based on a user-submitted report and is not official verification.',
    },
  };
}
