import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { dataStore } from '../services/dataStore.ts';

export async function listNotifications(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await dataStore.listNotifications(req.user!.id);
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await dataStore.markNotificationRead(String(req.params.id), req.user!.id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function markAllNotificationsRead(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await dataStore.markAllNotificationsRead(req.user!.id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
