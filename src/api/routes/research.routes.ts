import { Router, Request, Response, NextFunction } from 'express';
import type { ResearchService } from '../../services/ResearchService.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export function createResearchRoutes(service: ResearchService): Router {
  const router = Router();

  router.get(
    '/health',
    asyncHandler(async (req: Request, res: Response) => {
      res.json({ status: 'ok', service: 'ai-research-agent', timestamp: new Date().toISOString() });
    })
  );

  router.post(
    '/research',
    asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
      // 1. Validate the user payload using your existing Zod schema
      const query = service.validateQuery(req.body);

      console.log(`Agent parsing incoming user question: "${query}"`);

      // 2. Try to answer using your custom Pinecone RAG knowledge base first
      const ragResult = await service.executeRagSearch(query);

      // Check if the RAG engine explicitly gave up because it lacks matching files
      const isMissingKnowledge = ragResult.includes("I don't have enough verified information");

      if (!isMissingKnowledge) {
        console.log("Local RAG successfully resolved query!");
        res.status(200).json({
          aiAnswer: ragResult,
        });
        return;
      }

      // 3. Fallback Track: If local files don't have the answer, search your secondary database/web service
      console.log("Information not found in Pinecone docs. Dropping back to system database search...");
      const results = (await service.searchWeb(query)) as any;

      if (!results || !results.success || !results.data) {
        res.status(200).json({
          message: 'Result not found in any connected database or knowledge base.',
        });
        return;
      }

      // Synthesize structural schema details using your custom summary rule generator
      const humanSummary = await service.generateLLMSummary({
        query,
        type: results.type,
        data: results.data,
        fallbackAnswer: results.answer
      });

      // 4. Return the fallback synthesized answer
      res.status(200).json({
        aiAnswer: humanSummary,
      });
    })
  );

  return router;
}