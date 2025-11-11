import { Hono } from 'hono';
import { queryGenerator } from '../services/queryGenerator';
import type { QueryRequest, QueryResponse } from '../types';

const query = new Hono();

query.post('/', async (c) => {
  try {
    const body: QueryRequest = await c.req.json();

    // Validate required fields
    if (!body.question || typeof body.question !== 'string') {
      return c.json(
        {
          error: 'Bad Request',
          message: 'Request must include a "question" string',
        },
        400
      );
    }

    if (!body.model || typeof body.model !== 'string') {
      return c.json(
        {
          error: 'Bad Request',
          message: 'Request must include a "model" string',
        },
        400
      );
    }

    // Process the query
    const result = await queryGenerator.processQuery(
      body.question,
      body.model,
      body.userId,
      body.userName,
    );

    // Build response
    const response: QueryResponse = {
      question: body.question,
      explanation: result.explanation,
      graphqlQuery: result.query,
      timestamp: new Date().toISOString(),
      iterations: result.iterations,
      evaluationScore: result.evaluationScore,
    };

    // Include raw data if requested
    if (body.includeRawData !== false) {
      response.rawData = result.data;
    }

    return c.json(response);
  } catch (error) {
    console.error('Query endpoint error:', error);
    return c.json(
      {
        error: 'Internal Server Error',
        message: error instanceof Error ? error.message : 'Failed to process query',
      },
      500
    );
  }
});

export default query;
