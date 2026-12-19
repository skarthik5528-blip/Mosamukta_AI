import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServerApp } from '../server/index';

const app = createServerApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return app(
    req as unknown as Parameters<typeof app>[0],
    res as unknown as Parameters<typeof app>[1]
  );
}
