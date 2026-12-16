import express from 'express';
import cors from 'cors';
import { config as appConfig, validateConfig } from './config/index.js';
import { ResearchService } from './services/ResearchService.js';
import { createResearchRoutes } from './api/routes/research.routes.js';
import { errorHandler } from './api/middleware/errorHandler.js';
import {
  jsonBodyParser,
  normalizeBody,
  urlencodedBodyParser,
} from './api/middleware/bodyParser.js';

export function createApp() {
  validateConfig();

  const app = express();
  const researchService = new ResearchService();

  app.use(cors());
  app.use(jsonBodyParser);
  app.use(urlencodedBodyParser);
  app.use(normalizeBody);

  app.use('/api', createResearchRoutes(researchService));
  app.use(errorHandler);

  return { app, researchService };
}

export function startServer() {
  const { app } = createApp();

  app.listen(appConfig.port, () => {
    console.log(`AI Research Agent API running on http://localhost:${appConfig.port}`);
    console.log(`  LLM: Groq (${appConfig.llm.model})`);
    console.log(`  Health:  GET  /api/health`);
    console.log(`  Research: POST /api/research`);
    console.log(`  Sessions: GET  /api/research/sessions`);
  });
}
