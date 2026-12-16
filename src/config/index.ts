import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT ?? '3000', 10),
  llm: {
    apiKey: (process.env.LLM_API_KEY ?? '').trim(),
    baseUrl: process.env.LLM_BASE_URL ?? 'https://api.groq.com',
    model: process.env.LLM_MODEL ?? 'mixtral-8x7b-32768',
  },
  research: {
    maxSources: parseInt(process.env.MAX_SOURCES ?? '5', 10),
    maxContentLength: parseInt(process.env.MAX_CONTENT_LENGTH ?? '8000', 10),
    requestTimeoutMs: parseInt(process.env.REQUEST_TIMEOUT_MS ?? '30000', 10),
  },
  storage: {
    dataDir: path.resolve(process.env.DATA_DIR ?? './data'),
    notesDir: path.resolve(process.env.DATA_DIR ?? './data', 'notes'),
    sessionsDir: path.resolve(process.env.DATA_DIR ?? './data', 'sessions'),
  },
  vector: {
    enabled: process.env.VECTOR_MEMORY_ENABLED === 'true',
    dimensions: parseInt(process.env.VECTOR_DIMENSIONS ?? '1536', 10),
  },
  mcp: {
    enabled: process.env.MCP_ENABLED === 'true',
    serverUrl: process.env.MCP_SERVER_URL ?? '',
  },
  backend: {
    apiUrl: process.env.BACKEND_API_URL ?? 'http://localhost:3001',
  },
  browser: {
    enabled: process.env.BROWSER_AUTOMATION_ENABLED === 'true',
  },
  pinecone: {
    apiKey: process.env.PINECONE_API_KEY?.trim() ?? '',
    controllerHostUrl: process.env.PINECONE_CONTROLLER_HOST?.trim() ?? '',
    indexName: process.env.PINECONE_INDEX_NAME?.trim() ?? '',
  },
} as const;

export function validateConfig(): void {
  if (!config.llm.apiKey) {
    console.warn('LLM API key not configured. The app will run in direct web search mode only.');
  } else {
    const key = config.llm.apiKey;

    if (!key.startsWith('gsk_')) {
      throw new Error(
        'Invalid Groq API key. Keys should start with gsk- (from https://console.groq.com/keys).'
      );
    }

    if (!config.llm.baseUrl.includes('groq.com') && !process.env.LLM_BASE_URL) {
      console.warn('[config] Using a custom LLM base URL. Ensure it supports the OpenAI-compatible chat completions API.');
    }
  }

  if (config.pinecone.apiKey) {
    if (!config.pinecone.indexName) {
      throw new Error('PINECONE_INDEX_NAME is required when PINECONE_API_KEY is configured.');
    }

    if (!config.pinecone.controllerHostUrl) {
      console.warn('[config] PINECONE_CONTROLLER_HOST is not set. Pinecone may require a project-specific controller host URL for your API key.');
    }
  }
}
