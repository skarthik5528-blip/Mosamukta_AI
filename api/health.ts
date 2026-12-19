import type { IncomingMessage, ServerResponse } from 'node:http';

const DEFAULT_TEXT_MODEL = 'openai/gpt-oss-120b';
const DEFAULT_VISION_MODEL = 'qwen/qwen3.8-27b';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const groqConfigured =
    groqKey.length >= 16 &&
    !groqKey.toLowerCase().includes('your_actual') &&
    !groqKey.toLowerCase().includes('replace_with');

  const textModel = (process.env.GROQ_TEXT_MODEL || DEFAULT_TEXT_MODEL).trim() || DEFAULT_TEXT_MODEL;
  const visionModel =
    (process.env.GROQ_VISION_MODEL || DEFAULT_VISION_MODEL).trim() || DEFAULT_VISION_MODEL;

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(
    JSON.stringify({
      success: true,
      status: 'healthy',
      message: 'Mosamukta AI backend is running.',
      groqConfigured,
      textModel,
      visionModel,
    })
  );
}
