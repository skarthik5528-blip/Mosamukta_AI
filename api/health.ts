import type { IncomingMessage, ServerResponse } from 'node:http';

const DEFAULT_TEXT_MODEL = 'openai/gpt-oss-120b';
const DEFAULT_VISION_MODEL = 'qwen/qwen3.8-27b';

function hasKey(raw: string | undefined): boolean {
  const trimmed = (raw || '').trim();
  return (
    trimmed.length >= 12 &&
    !trimmed.toLowerCase().includes('your_actual') &&
    !trimmed.toLowerCase().includes('replace_with')
  );
}

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  const groqConfigured = hasKey(process.env.GROQ_API_KEY);
  const ttsProvider = hasKey(process.env.SARVAM_API_KEY)
    ? 'sarvam'
    : hasKey(process.env.GOOGLE_TTS_API_KEY)
    ? 'google-tts'
    : null;

  const textModel = (process.env.GROQ_TEXT_MODEL || DEFAULT_TEXT_MODEL).trim() || DEFAULT_TEXT_MODEL;
  const visionModel =
    (process.env.GROQ_VISION_MODEL || DEFAULT_VISION_MODEL).trim() || DEFAULT_VISION_MODEL;

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(
    JSON.stringify({
      success: true,
      status: 'healthy',
      message: 'Mosamukta AI backend is running.',
      groqConfigured,
      ttsConfigured: Boolean(ttsProvider),
      ttsProvider,
      textModel,
      visionModel,
    })
  );
}
