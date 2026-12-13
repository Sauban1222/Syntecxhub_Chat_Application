import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.ts';
import { env } from '../config/env.ts';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: `API endpoint ${req.method} ${req.originalUrl} not found`,
  });
}

export function errorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
    });
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: firstIssue?.message || 'Invalid request input',
      errors: err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  if (err?.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({
      success: false,
      code: 'FILE_TOO_LARGE',
      message: 'File size exceeds the 5 MB upload limit',
    });
    return;
  }

  if (err?.code === 11000) {
    const key = Object.keys(err.keyPattern || {})[0] || 'field';
    res.status(409).json({
      success: false,
      code: 'DUPLICATE_ENTRY',
      message: `An account with this ${key} already exists`,
    });
    return;
  }

  if (env.nodeEnv !== 'test') {
    console.error('[Server Error]', err);
  }

  res.status(500).json({
    success: false,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred. Please try again.',
  });
}
