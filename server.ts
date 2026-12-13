import { startServer } from './server/src/server.ts';

startServer().catch((err) => {
  console.error('[Syntecx Chat] Fatal startup error:', err);
  process.exit(1);
});
