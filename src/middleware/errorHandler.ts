import type { Context } from 'hono';
import type { ApiError } from '../types';

export function errorHandler(err: Error, c: Context) {
  console.error('Error:', err);

  const response: ApiError = {
    error: err.name || 'Internal Server Error',
    message: err.message || 'An unexpected error occurred',
  };

  // Add stack trace in development
  if (process.env.NODE_ENV === 'development') {
    response.details = err.stack;
  }

  return c.json(response, 500);
}
