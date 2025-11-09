import type { Env } from '../types';

function loadEnv(): Env {
  const requiredVars = [
    'LM_STUDIO_ENDPOINT',
    'GRAPHQL_ENDPOINT',
    'API_KEYS'
  ];

  const missing = requiredVars.filter(v => !process.env[v]);

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  return {
    LM_STUDIO_ENDPOINT: process.env.LM_STUDIO_ENDPOINT!,
    GRAPHQL_ENDPOINT: process.env.GRAPHQL_ENDPOINT!,
    GRAPHQL_API_KEY: process.env.GRAPHQL_API_KEY,
    PORT: process.env.PORT || '4444',
    NODE_ENV: process.env.NODE_ENV || 'development',
    API_KEYS: process.env.API_KEYS!,
  };
}

export const env = loadEnv();

// Parse API keys into an array
export const apiKeys = env.API_KEYS.split(',').map(key => key.trim()).filter(Boolean);

export function isValidApiKey(key: string): boolean {
  return apiKeys.includes(key);
}
