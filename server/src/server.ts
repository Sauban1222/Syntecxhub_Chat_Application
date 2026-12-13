import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createExpressApp } from './app.ts';
import { ensureDatabaseReady } from './config/db.ts';
import { env } from './config/env.ts';
import { initializeSocketIO } from './sockets/index.ts';

export async function startServer() {
  const app = createExpressApp(() => ensureDatabaseReady());
  ensureDatabaseReady().catch((err) => {
    console.error('[Syntecx Chat] Initial database setup failed:', err);
  });
  const httpServer = http.createServer(app);
  initializeSocketIO(httpServer);

  const rootDir = process.cwd();

  const distDir = path.resolve(rootDir, 'dist');

  if (env.nodeEnv === 'production' && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      root: rootDir,
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  return new Promise<http.Server>((resolve) => {
    httpServer.listen(env.port, '0.0.0.0', () => {
      console.log(`[Syntecx Chat] Server running on http://0.0.0.0:${env.port}`);
      resolve(httpServer);
    });
  });
}
