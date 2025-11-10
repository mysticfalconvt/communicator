import { Hono } from 'hono';
import { lmStudio } from '../services/lmStudio';
import type { ModelsResponse } from '../types';

const models = new Hono();

models.get('/', async (c) => {
  // Use getModelsWithLimits to get token limits if available
  const lmModels = await lmStudio.getModelsWithLimits();

  const response: ModelsResponse = {
    models: lmModels.map((model) => ({
      id: model.id,
      name: model.id, // Can customize this if LM Studio provides a display name
      available: true,
      maxContextLength:
        model.max_context_length > 0 ? model.max_context_length : undefined,
    })),
  };
  console.log(response);

  return c.json(response);
});

export default models;
