import { cors as honoCors } from 'hono/cors';

export const cors = honoCors({
  origin: '*', // Configure this based on your frontend domain
  allowMethods: ['GET', 'POST', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'X-API-Key'],
  exposeHeaders: ['Content-Length'],
  maxAge: 600,
  credentials: true,
});
