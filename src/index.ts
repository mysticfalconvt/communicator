import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { cors } from './middleware/cors';
import { authMiddleware } from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import { env } from './config/env';

// Import routes
import models from './routes/models';
import chat from './routes/chat';
import query from './routes/query';

const app = new Hono();

// Global middleware
app.use('*', logger());
app.use('*', cors);

// Error handling
app.onError(errorHandler);

// Health check endpoint (no auth required)
app.get('/', (c) => {
  return c.json({
    name: 'Communicator API',
    version: '1.0.0',
    status: 'healthy',
    endpoints: {
      models: 'GET /api/models',
      chat: 'POST /api/chat',
      query: 'POST /api/query',
    },
  });
});

app.get('/health', (c) => {
  return c.json({ status: 'ok' });
});

// API routes (with authentication)
const api = new Hono();
api.use('*', authMiddleware);

api.route('/models', models);
api.route('/chat', chat);
api.route('/query', query);

app.route('/api', api);

// 404 handler
app.notFound((c) => {
  return c.json({ error: 'Not Found', message: 'The requested endpoint does not exist' }, 404);
});

// Start server
const port = parseInt(env.PORT, 10);

console.log(`🚀 Communicator API starting...`);
console.log(`📡 LM Studio: ${env.LM_STUDIO_ENDPOINT}`);
console.log(`🔍 GraphQL: ${env.GRAPHQL_ENDPOINT}`);
console.log(`🔑 API Keys configured: ${env.API_KEYS.split(',').length}`);

export default {
  port,
  fetch: app.fetch,
};

console.log(`✅ Server running on http://localhost:${port}`);
