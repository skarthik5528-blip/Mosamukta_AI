import type { IncomingMessage, ServerResponse } from 'node:http';
import type express from 'express';
import { createServerApp } from '../server/index.js';

let cachedApp: express.Express | null = null;
let initError: Error | null = null;

function getApp(): express.Express {
  if (cachedApp) return cachedApp;
  if (initError) throw initError;
  try {
    cachedApp = createServerApp();
    return cachedApp;
  } catch (err) {
    initError = err instanceof Error ? err : new Error(String(err));
    throw initError;
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const app = getApp();
    return app(
      req as unknown as Parameters<express.Express>[0],
      res as unknown as Parameters<express.Express>[1]
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server initialization failed.';
    console.error('[Mosamukta Vercel Handler Error]', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          ok: false,
          code: 'SERVER_INIT_ERROR',
          error: `Backend initialization error: ${message}`,
        })
      );
    }
  }
}
