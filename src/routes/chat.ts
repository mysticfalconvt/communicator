import { Hono } from 'hono';
import { lmStudio } from '../services/lmStudio';
import type { ChatCompletionRequest } from '../types';

const chat = new Hono();

chat.post('/', async (c) => {
  try {
    const body: ChatCompletionRequest = await c.req.json();

    // Validate required fields
    if (!body.model || !body.messages || !Array.isArray(body.messages)) {
      return c.json(
        {
          error: 'Bad Request',
          message: 'Request must include "model" and "messages" array',
        },
        400
      );
    }

    // Pass through to LM Studio
    const response = await lmStudio.chatCompletion(body);

    return c.json(response);
  } catch (error) {
    console.error('Chat endpoint error:', error);
    return c.json(
      {
        error: 'Internal Server Error',
        message: error instanceof Error ? error.message : 'Failed to process chat request',
      },
      500
    );
  }
});

export default chat;
