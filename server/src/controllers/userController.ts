import bcrypt from 'bcryptjs';
import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { dataStore } from '../services/dataStore.ts';
import { AppError } from '../utils/errors.ts';
import { isSafeMediaUrl, sanitizePublicUser, sanitizeSelfUser } from '../utils/sanitize.ts';
import { updatePasswordSchema, updateProfileSchema } from '../validators/schemas.ts';

export async function listUsers(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const onlineOnly = req.query.onlineOnly === 'true';
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 40;

    const users = await dataStore.listUsers({
      excludeUserId: req.user!.id,
      search,
      onlineOnly,
      limit: Number.isFinite(limit) ? limit : 40,
    });

    res.json({ success: true, users });
  } catch (err) {
    next(err);
  }
}

export async function getUserById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await dataStore.findUserById(String(req.params.id));
    if (!user) {
      throw new AppError('User not found', 404);
    }
    if (user._id === req.user!.id) {
      res.json({ success: true, user: sanitizeSelfUser(user) });
      return;
    }
    res.json({ success: true, user: sanitizePublicUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = updateProfileSchema.parse(req.body);
    if (parsed.avatar !== undefined && !isSafeMediaUrl(parsed.avatar)) {
      throw new AppError('Invalid avatar URL scheme', 400);
    }

    const updated = await dataStore.updateUser(req.user!.id, parsed);
    if (!updated) {
      throw new AppError('Account not found', 404);
    }

    res.json({
      success: true,
      user: sanitizeSelfUser(updated),
    });
  } catch (err) {
    next(err);
  }
}

export async function updatePassword(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = updatePasswordSchema.parse(req.body);
    const user = await dataStore.findUserById(req.user!.id, true);
    if (!user) {
      throw new AppError('Account not found', 404);
    }

    const valid = await bcrypt.compare(parsed.currentPassword, user.password);
    if (!valid) {
      throw new AppError('Current password is incorrect', 401, 'INVALID_PASSWORD');
    }

    const passwordHash = await bcrypt.hash(parsed.newPassword, 12);
    await dataStore.updateUser(user._id, { password: passwordHash });

    res.json({
      success: true,
      message: 'Password updated successfully',
    });
  } catch (err) {
    next(err);
  }
}
