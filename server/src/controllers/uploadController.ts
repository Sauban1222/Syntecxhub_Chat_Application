import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { getUploadsDirectory, persistUploadedFile } from '../middleware/upload.ts';
import { AppError } from '../utils/errors.ts';

export async function uploadFile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.file) {
      throw new AppError('No file provided', 400, 'NO_FILE');
    }
    const uploaded = await persistUploadedFile(req.file);
    res.status(201).json({ success: true, file: uploaded });
  } catch (err) {
    next(err);
  }
}

export function serveUploadedFile(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  try {
    const rawName = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(rawName)) {
      throw new AppError('Invalid file name', 400);
    }

    const uploadsDir = getUploadsDirectory();
    const resolvedPath = path.resolve(uploadsDir, rawName);
    if (!resolvedPath.startsWith(uploadsDir + path.sep)) {
      throw new AppError('Access denied', 403);
    }

    if (!fs.existsSync(resolvedPath)) {
      throw new AppError('File not found', 404);
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolvedPath);
  } catch (err) {
    next(err);
  }
}
