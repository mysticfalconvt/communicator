import type { Context, Next } from 'hono';
import { isValidApiKey } from '../config/env';

export async function authMiddleware(c: Context, next: Next) {
  const apiKey = c.req.header('X-API-Key');

  if (!apiKey) {
    return c.json(
      {
        error: 'Unauthorized',
        message: 'API key is required. Provide it in the X-API-Key header.',
      },
      401
    );
  }

  if (!isValidApiKey(apiKey)) {
    return c.json(
      {
        error: 'Unauthorized',
        message: 'Invalid API key.',
      },
      401
    );
  }

  await next();
}
