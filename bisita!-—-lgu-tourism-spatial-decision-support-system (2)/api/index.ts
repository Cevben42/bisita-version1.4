import type { IncomingMessage, ServerResponse } from 'http';
import { createApiApp } from '../src/server/app.js';
import { initDatabase } from '../src/server/store.js';

let initializedApp: ReturnType<typeof createApiApp> | null = null;

function getApp() {
  if (!initializedApp) {
    initDatabase();
    initializedApp = createApiApp();
  }
  return initializedApp;
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.url) {
    const url = new URL(req.url, 'http://localhost');
    const rewrittenPath = url.searchParams.get('__path');
    if (rewrittenPath !== null) {
      url.searchParams.delete('__path');
      const normalized = rewrittenPath.startsWith('/') ? rewrittenPath : `/${rewrittenPath}`;
      const qs = url.searchParams.toString();
      req.url = `/api${normalized === '/' ? '' : normalized}${qs ? `?${qs}` : ''}`;
    } else if (url.pathname === '/api/index') {
      const qs = url.searchParams.toString();
      req.url = `/api${qs ? `?${qs}` : ''}`;
    }
  }

  const app = getApp();
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
