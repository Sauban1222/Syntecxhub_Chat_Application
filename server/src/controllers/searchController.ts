import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { dataStore } from '../services/dataStore.ts';

export async function globalSearch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const results = await dataStore.searchGlobal(req.user!.id, q);
    res.json({ success: true, ...results });
  } catch (err) {
    next(err);
  }
}
