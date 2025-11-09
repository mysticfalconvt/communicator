import { Hono } from 'hono';
import { lmStudio } from '../services/lmStudio';
import type { ModelsResponse } from '../types';

const models = new Hono();

models.get('/', async (c) => {
  const lmModels = await lmStudio.getModels();

  const response: ModelsResponse = {
    models: lmModels.map((model) => ({
      id: model.id,
      name: model.id, // Can customize this if LM Studio provides a display name
      available: true,
    })),
  };

  return c.json(response);
});

export default models;
