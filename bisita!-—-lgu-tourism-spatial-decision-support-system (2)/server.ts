import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { createApiApp } from './src/server/app';
import { initDatabase } from './src/server/store';

dotenv.config();

const PORT = 3000;

initDatabase();

async function startServer() {
  const app = createApiApp();

  // Route clean entry paths cleanly to SPA
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BisiTa! LGU Tourism SDSS listening on http://localhost:${PORT}`);
  });
}

startServer();
