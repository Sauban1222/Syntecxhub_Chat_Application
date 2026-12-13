import type { IncomingMessage, ServerResponse } from 'node:http';
import { createExpressApp } from '../server/src/app.ts';
import { ensureDatabaseReady } from '../server/src/config/db.ts';
import { getSocketServer } from '../server/src/services/socketEmitter.ts';
import { initializeSocketIO } from '../server/src/sockets/index.ts';

const app = createExpressApp(() => ensureDatabaseReady());

export default async function handler(
  req: IncomingMessage & { url?: string },
  res: ServerResponse
) {
  await ensureDatabaseReady();

  const serverWithSocket = (res as unknown as { socket?: { server?: any } })?.socket?.server;
  if (serverWithSocket && !getSocketServer()) {
    try {
      initializeSocketIO(serverWithSocket);
    } catch {
      // Serverless runtimes without raw http.Server upgrade hooks fall back to REST sync
    }
  }

  if (req.url?.startsWith('/socket.io')) {
    const io = getSocketServer() as unknown as {
      engine?: { handleRequest?: (rq: IncomingMessage, rs: ServerResponse) => void };
    } | null;
    if (io?.engine?.handleRequest) {
      io.engine.handleRequest(req, res);
      return;
    }
  }

  return app(req as any, res as any);
}
