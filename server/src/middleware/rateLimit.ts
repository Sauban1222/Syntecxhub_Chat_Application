import { rateLimit } from 'express-rate-limit';

const disabled = () => process.env.DISABLE_RATE_LIMIT === 'true';

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: disabled,
  message: {
    success: false,
    code: 'RATE_LIMITED',
    message: 'Too many authentication attempts. Please wait a few minutes and try again.',
  },
});

export const messageRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: disabled,
  message: {
    success: false,
    code: 'RATE_LIMITED',
    message: 'You are sending messages too quickly. Please slow down briefly.',
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  skip: disabled,
  message: {
    success: false,
    code: 'RATE_LIMITED',
    message: 'Rate limit exceeded. Please try again shortly.',
  },
});
