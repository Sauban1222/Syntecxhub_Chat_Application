import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import {
  clearAuthCookie,
  setAuthCookie,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { dataStore } from '../services/dataStore.ts';
import { AppError } from '../utils/errors.ts';
import { signToken } from '../utils/jwt.ts';
import { isSafeMediaUrl, sanitizeSelfUser } from '../utils/sanitize.ts';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/schemas.ts';

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = registerSchema.parse(req.body);
    if (parsed.avatar && !isSafeMediaUrl(parsed.avatar)) {
      throw new AppError('Invalid avatar URL', 400);
    }

    const existing = await dataStore.findUserByEmailOrUsername(parsed.email, parsed.username);
    if (existing) {
      if (existing.email.toLowerCase() === parsed.email.toLowerCase()) {
        throw new AppError('An account with this email already exists', 409, 'DUPLICATE_EMAIL');
      }
      throw new AppError('This username is already taken', 409, 'DUPLICATE_USERNAME');
    }

    const passwordHash = await bcrypt.hash(parsed.password, 12);
    const user = await dataStore.createUser({
      name: parsed.name,
      username: parsed.username,
      email: parsed.email,
      passwordHash,
      avatar: parsed.avatar || '',
    });

    const token = signToken({ userId: user._id, username: user.username });
    setAuthCookie(req, res, token);

    res.status(201).json({
      success: true,
      user: sanitizeSelfUser(user),
      token,
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = loginSchema.parse(req.body);
    const user = await dataStore.findUserForLogin(parsed.identifier);
    if (!user) {
      throw new AppError('Invalid email/username or password', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await bcrypt.compare(parsed.password, user.password);
    if (!valid) {
      throw new AppError('Invalid email/username or password', 401, 'INVALID_CREDENTIALS');
    }

    const updated = await dataStore.updateUser(user._id, {
      isOnline: true,
      lastSeen: new Date(),
    });

    const token = signToken({ userId: user._id, username: user.username });
    setAuthCookie(req, res, token);

    res.json({
      success: true,
      user: sanitizeSelfUser(updated || user),
      token,
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.user?.id) {
      await dataStore.updateUser(req.user.id, {
        isOnline: false,
        lastSeen: new Date(),
      });
    }
    clearAuthCookie(req, res);
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
}

export async function getMe(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user?.id) {
      throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
    }
    const user = await dataStore.findUserById(req.user.id);
    if (!user) {
      throw new AppError('Account not found', 404);
    }
    res.json({
      success: true,
      user: sanitizeSelfUser(user),
    });
  } catch (err) {
    next(err);
  }
}

export async function getSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    let token = '';
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && typeof req.cookies.syntecx_token === 'string') {
      token = req.cookies.syntecx_token;
    }

    if (!token) {
      res.json({ success: true, authenticated: false, user: null });
      return;
    }

    try {
      const { verifyToken } = await import('../utils/jwt.ts');
      const payload = verifyToken(token);
      const user = await dataStore.findUserById(payload.userId);
      if (!user) {
        res.json({ success: true, authenticated: false, user: null });
        return;
      }
      res.json({
        success: true,
        authenticated: true,
        user: sanitizeSelfUser(user),
        token,
      });
    } catch {
      res.json({ success: true, authenticated: false, user: null });
    }
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email } = forgotPasswordSchema.parse(req.body);
    const user = await dataStore.findUserByEmail(email);

    if (user) {
      const rawToken = crypto.randomBytes(4).toString('hex').toUpperCase();
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expires = new Date(Date.now() + 15 * 60 * 1000);
      await dataStore.updateUser(user._id, {
        resetTokenHash: tokenHash,
        resetTokenExpires: expires,
      });

      if (process.env.NODE_ENV !== 'production') {
        console.info(`[Auth] Password reset verification code generated for ${email}: ${rawToken}`);
      }
    }

    res.json({
      success: true,
      message:
        'If an account with that email exists, a password recovery verification code has been issued.',
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = resetPasswordSchema.parse(req.body);
    const user = await dataStore.findUserByEmail(parsed.email, true);
    if (!user || !user.resetTokenHash || !user.resetTokenExpires) {
      throw new AppError('Invalid or expired password reset code', 400, 'INVALID_RESET_TOKEN');
    }

    const expiresAt = new Date(user.resetTokenExpires).getTime();
    if (Date.now() > expiresAt) {
      throw new AppError('Password reset code has expired. Please request a new one.', 400, 'RESET_EXPIRED');
    }

    const providedHash = crypto
      .createHash('sha256')
      .update(parsed.resetToken.trim().toUpperCase())
      .digest('hex');

    if (providedHash !== user.resetTokenHash) {
      throw new AppError('Invalid or expired password reset code', 400, 'INVALID_RESET_TOKEN');
    }

    const passwordHash = await bcrypt.hash(parsed.newPassword, 12);
    await dataStore.updateUser(user._id, {
      password: passwordHash,
      resetTokenHash: null,
      resetTokenExpires: null,
    });

    res.json({
      success: true,
      message: 'Your password has been updated. You can now log in.',
    });
  } catch (err) {
    next(err);
  }
}
