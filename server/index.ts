import 'dotenv/config';
import express from 'express';
import { chatAssistantService } from './chatService';
import { createFeedRouter } from './feedRoutes';
import {
  combinedAnalysisService,
  getConfiguredModels,
  imageAnalysisService,
  isGroqKeyConfigured,
  linkAnalysisService,
  messageAnalysisService,
  sanitizeText,
  testGroqConnection,
} from './groqService';
import {
  INVALID_MESSAGE_USER_PROMPT,
  validateMessageRelevance,
} from './messageRelevanceService';
import type { UILanguage } from '../src/types/analysis';

function parseUiLang(raw: unknown): UILanguage {
  const s = String(raw || 'en');
  return ['en', 'kn', 'hi', 'te', 'ta'].includes(s) ? (s as UILanguage) : 'en';
}

export function createServerApp() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  // Production-ready CORS middleware
  app.use((req, res, next) => {
    const allowedRaw =
      process.env.ALLOWED_ORIGINS ||
      process.env.VITE_PUBLIC_APP_URL ||
      'http://localhost:5173,http://127.0.0.1:5173';
    const allowedSet = new Set(
      allowedRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
    const origin = req.headers.origin;
    if (origin && (allowedSet.has('*') || allowedSet.has(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,x-user-id');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    const { textModel, visionModel } = getConfiguredModels();
    res.json({
      status: 'ok',
      groqConfigured: isGroqKeyConfigured(),
      textModel,
      visionModel,
    });
  });

  app.post('/api/test-connection', async (_req, res) => {
    const result = await testGroqConnection();
    res.status(result.success ? 200 : result.status).json(result);
  });

  // Shared handler for relevance-validated message fraud analysis
  const handleAnalyzeMessage = async (req: express.Request, res: express.Response) => {
    const body = req.body as { message?: unknown; uiLang?: unknown };
    const cleaned = sanitizeText(body?.message, 4000);
    if (cleaned.length < 2) {
      res.status(200).json({
        ok: false,
        code: 'INVALID_MESSAGE',
        category: 'UNREADABLE_OR_INVALID',
        error: INVALID_MESSAGE_USER_PROMPT,
      });
      return;
    }

    // Step 1: Semantic relevance validation via Groq
    const rel = await validateMessageRelevance(cleaned);
    if (!rel.ok || !rel.data) {
      res.status(rel.status).json({
        ok: false,
        code: rel.code,
        error: rel.errorMessage,
        rateLimitInfo: rel.rateLimitInfo,
      });
      return;
    }

    if (
      rel.data.category === 'NON_FINANCIAL' ||
      rel.data.category === 'UNREADABLE_OR_INVALID'
    ) {
      res.status(200).json({
        ok: false,
        code: 'INVALID_MESSAGE',
        category: rel.data.category,
        error: INVALID_MESSAGE_USER_PROMPT,
      });
      return;
    }

    // Step 2: Run Groq fraud analysis for FINANCIAL_RELATED or INSUFFICIENT_CONTEXT
    const result = await messageAnalysisService({
      message: cleaned,
      uiLang: parseUiLang(body?.uiLang),
    });
    if (!result.ok || !result.data) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        error: result.errorMessage,
        rateLimitInfo: result.rateLimitInfo,
      });
      return;
    }

    if (rel.data.category === 'INSUFFICIENT_CONTEXT') {
      result.data.limitations = [
        'Short or incomplete message: provide the complete message (including sender or links) for a more reliable assessment.',
        ...result.data.limitations,
      ];
    }

    res.json({
      ok: true,
      relevanceCategory: rel.data.category,
      data: result.data,
      rateLimitInfo: result.rateLimitInfo,
    });
  };

  app.post('/api/ai/analyze-message', handleAnalyzeMessage);
  app.post('/api/analyze/message', handleAnalyzeMessage);

  // Separate Groq-powered AI Doubt-Clearing Chatbot endpoint
  app.post('/api/ai/chat', async (req, res) => {
    const body = req.body as {
      message?: unknown;
      conversationHistory?: unknown;
      imageDataUrl?: unknown;
      documentText?: unknown;
      documentName?: unknown;
      uiLang?: unknown;
      consent?: unknown;
    };
    const result = await chatAssistantService({
      message: body?.message,
      conversationHistory: body?.conversationHistory,
      imageDataUrl: body?.imageDataUrl,
      documentText: body?.documentText,
      documentName: body?.documentName,
      uiLang: parseUiLang(body?.uiLang),
      consent: body?.consent === true,
    });

    if (!result.ok || !result.data) {
      res.status(result.status).json({
        success: false,
        code: result.code,
        error: result.errorMessage,
        rateLimitInfo: result.rateLimitInfo,
      });
      return;
    }

    res.json({
      success: true,
      reply: result.data.reply,
      model: result.data.model,
      rateLimitInfo: result.rateLimitInfo,
    });
  });

  app.post('/api/analyze/link', async (req, res) => {
    const body = req.body as {
      url?: unknown;
      associatedMessage?: unknown;
      claimedLender?: unknown;
      uiLang?: unknown;
      consent?: unknown;
    };
    const result = await linkAnalysisService({
      url: body?.url,
      associatedMessage: body?.associatedMessage,
      claimedLender: body?.claimedLender,
      uiLang: parseUiLang(body?.uiLang),
      consent: body?.consent === true,
    });
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        error: result.errorMessage,
        rateLimitInfo: result.rateLimitInfo,
      });
      return;
    }
    res.json({ ok: true, data: result.data, rateLimitInfo: result.rateLimitInfo });
  });

  app.post('/api/analyze/image', async (req, res) => {
    const body = req.body as {
      imageDataUrl?: unknown;
      ocrHint?: unknown;
      uiLang?: unknown;
    };
    const result = await imageAnalysisService({
      imageDataUrl: body?.imageDataUrl,
      ocrHint: body?.ocrHint,
      uiLang: parseUiLang(body?.uiLang),
    });
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        error: result.errorMessage,
        rateLimitInfo: result.rateLimitInfo,
      });
      return;
    }
    res.json({ ok: true, data: result.data, rateLimitInfo: result.rateLimitInfo });
  });

  app.post('/api/analyze/combined', async (req, res) => {
    const body = req.body as {
      message?: unknown;
      url?: unknown;
      imageDataUrl?: unknown;
      uiLang?: unknown;
      consent?: unknown;
    };
    const result = await combinedAnalysisService({
      message: body?.message,
      url: body?.url,
      imageDataUrl: body?.imageDataUrl,
      uiLang: parseUiLang(body?.uiLang),
      consent: body?.consent === true,
    });
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        error: result.errorMessage,
        rateLimitInfo: result.rateLimitInfo,
      });
      return;
    }
    res.json({ ok: true, data: result.data, rateLimitInfo: result.rateLimitInfo });
  });

  app.use('/api/feed', createFeedRouter());

  return app;
}

const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));

if (isMain) {
  const port = Number(process.env.PORT) || 8787;
  const app = createServerApp();
  app.listen(port, () => {
    console.info(`Mosamukta AI Groq backend listening on http://localhost:${port}`);
  });
}
