import type { NextFunction, Request, Response } from 'express';
import { dataStore } from '../services/dataStore.ts';
import { AppError } from '../utils/errors.ts';
import { verifyToken } from '../utils/jwt.ts';

export const AUTH_COOKIE_NAME = 'syntecx_token';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    username: string;
  };
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

export function setAuthCookie(req: Request, res: Response, token: string): void {
  const https = isHttpsRequest(req);
  const parts = [
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${7 * 24 * 60 * 60}`,
  ];
  if (https) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearAuthCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  const parts = [
    `${AUTH_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (https) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function verifyCsrfOnCookieMutation(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  if (req.headers['x-requested-with'] === 'SyntecxChat') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host.split(',')[0].trim();
    } catch {
      return false;
    }
  }
  return false;
}

const lastPresenceTouch = new Map<string, number>();

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    let token = '';
    let viaCookie = false;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && typeof req.cookies[AUTH_COOKIE_NAME] === 'string') {
      token = req.cookies[AUTH_COOKIE_NAME];
      viaCookie = true;
    }

    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    if (viaCookie && !verifyCsrfOnCookieMutation(req)) {
      throw new AppError('CSRF validation failed', 403, 'CSRF_FAILED');
    }

    const payload = verifyToken(token);
    const user = await dataStore.findUserById(payload.userId);
    if (!user) {
      throw new AppError('Session invalid or account no longer exists', 401, 'UNAUTHORIZED');
    }

    const now = Date.now();
    const lastTouch = lastPresenceTouch.get(user._id) || 0;
    if (now - lastTouch > 30_000) {
      lastPresenceTouch.set(user._id, now);
      dataStore
        .updateUser(user._id, {
          isOnline: true,
          lastSeen: new Date(now),
        })
        .catch(() => {});
    }

    req.user = { id: user._id, username: user.username };
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
    } else {
      next(new AppError('Your session has expired. Please log in again.', 401, 'TOKEN_EXPIRED'));
    }
  }
}
