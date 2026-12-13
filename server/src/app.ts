import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { isMongoConnected } from './config/db.ts';
import { env } from './config/env.ts';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.ts';
import { apiRateLimiter } from './middleware/rateLimit.ts';
import authRoutes from './routes/authRoutes.ts';
import conversationRoutes from './routes/conversationRoutes.ts';
import groupRoutes from './routes/groupRoutes.ts';
import messageRoutes from './routes/messageRoutes.ts';
import notificationRoutes from './routes/notificationRoutes.ts';
import roomRoutes from './routes/roomRoutes.ts';
import userRoutes from './routes/userRoutes.ts';
import utilityRoutes from './routes/utilityRoutes.ts';

export function createAllowedOrigins(): string[] {
  const list = [
    env.appUrl,
    env.clientUrl,
    ...env.corsAllowedOrigins,
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ].filter(Boolean);
  return Array.from(new Set(list));
}

export function isOriginAllowed(origin: string | undefined, requestHost?: string): boolean {
  if (!origin) return true;
  const allowedOrigins = createAllowedOrigins();
  if (allowedOrigins.includes(origin)) return true;

  try {
    const parsed = new URL(origin);
    if (requestHost) {
      const cleanHost = requestHost.split(',')[0].trim();
      if (parsed.host === cleanHost) return true;
    }
    if (
      parsed.hostname.endsWith('.run.app') ||
      parsed.hostname.endsWith('.vercel.app') ||
      parsed.hostname.endsWith('.workers.dev') ||
      parsed.hostname.endsWith('.pages.dev') ||
      parsed.hostname.endsWith('.netlify.app') ||
      parsed.hostname.endsWith('.onrender.com') ||
      parsed.hostname.endsWith('.up.railway.app') ||
      parsed.hostname.endsWith('.fly.dev') ||
      parsed.hostname.endsWith('.googleusercontent.com') ||
      parsed.hostname.endsWith('.cloudworkstations.dev') ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function createExpressApp(
  dbReady?: Promise<unknown> | (() => Promise<unknown>)
) {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginResourcePolicy: false,
      frameguard: false,
      hsts: env.isProduction,
    })
  );

  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin;
      const reqHost = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
      if (isOriginAllowed(origin, reqHost)) {
        callback(null, { origin: true, credentials: true });
      } else {
        callback(null, { origin: false });
      }
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    if (dbReady) {
      try {
        await (typeof dbReady === 'function' ? dbReady() : dbReady);
      } catch {
        // report current connection state below
      }
    }
    res.json({
      success: true,
      status: 'ok',
      service: 'Syntecx Chat API',
      database: isMongoConnected() ? 'mongodb' : 'local-store',
    });
  });

  if (dbReady) {
    app.use('/api', async (_req, _res, next) => {
      try {
        await (typeof dbReady === 'function' ? dbReady() : dbReady);
        next();
      } catch (err) {
        next(err);
      }
    });
  }

  app.use('/api', apiRateLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/conversations', conversationRoutes);
  app.use('/api/messages', messageRoutes);
  app.use('/api/groups', groupRoutes);
  app.use('/api/rooms', roomRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api', utilityRoutes);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
