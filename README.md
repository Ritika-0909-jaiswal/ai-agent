# AI Research Agent

A modular TypeScript/Node.js AI research agent that plans research, searches the web, extracts sources, stores notes, and generates cited reports via REST API.

## Features

- **Research pipeline**: Plan → Search → Extract → Synthesize → Report
- **Web search & extraction**: DuckDuckGo search + Cheerio content extraction
- **Intermediate notes**: JSONL note storage per session
- **Cited reports**: Executive summary, findings, detailed analysis with citations
- **REST API**: Full HTTP interface for research workflows
- **Extensible architecture**:
  - Vector memory (`VectorMemoryStore`) — swap for Pinecone/Qdrant/Chroma
  - RAG pipeline (`DefaultRAGPipeline`) — ingest chunks, retrieve context
  - Multi-agent collaboration (`MessageBus`, `AgentRegistry`)
  - LangGraph adapter (`LangGraphAdapter`) — node graph mapping
  - MCP tools (`MCPClient`, `MCPToolAdapter`)
  - Browser automation stub (`browserAutomationTool`)

## Quick Start

```bash
npm install
cp .env.example .env   # add your LLM_API_KEY
npm run dev
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/research` | Run full research (sync) |
| POST | `/api/research/sessions` | Create session only |
| POST | `/api/research/sessions/:id/run` | Run existing session |
| GET | `/api/research/sessions` | List all sessions |
| GET | `/api/research/sessions/:id` | Get session details |
| GET | `/api/agents` | List registered agents |
| GET | `/api/tools` | List available tools |
| GET | `/api/graph` | LangGraph node definition |

## Example Request

```bash
curl -X POST http://localhost:3000/api/research \
  -H "Content-Type: application/json" \
  -d '{"query": "Latest advances in quantum computing error correction", "maxSources": 5}'
```

## Project Structure

```
src/
├── agents/          # Planner, Searcher, Extractor, Synthesizer, Orchestrator
├── api/             # Express routes & middleware
├── config/          # Environment configuration
├── core/            # Types, AgentContext, MessageBus, AgentRegistry
├── integrations/    # LangGraph & MCP adapters
├── llm/             # Groq provider
├── memory/          # Notes, sessions, vector memory
├── rag/             # RAG pipeline & document chunker
├── services/        # ResearchService
├── tools/           # Web search, extract, MCP, browser stubs
├── index.ts         # Entry point
└── server.ts        # Express app bootstrap
```

## Configuration

See `.env.example` for all options. Key variables:

- `LLM_API_KEY` — Required. Your Groq API key (starts with `gsk_`)
- `LLM_MODEL` — Model name (default: `mixtral-8x7b-32768`)
- `LLM_BASE_URL` — API base URL (default: `https://api.groq.com`)
- `VECTOR_MEMORY_ENABLED` — Enable RAG context during synthesis
- `MCP_ENABLED` — Enable MCP tool integration

## Scripts

- `npm run dev` — Development with hot reload
- `npm run build` — Compile TypeScript
- `npm start` — Run compiled server
- `npm run typecheck` — Type check without emit

## Extending

### Add a new tool

```typescript
tools.register({
  name: 'my_tool',
  description: 'Does something',
  execute: async (input) => { /* ... */ },
});
```

### Add a new agent

```typescript
registry.register({
  id: 'my_agent',
  name: 'My Agent',
  description: '...',
  run: async (ctx, input) => { /* ... */ },
});
```

### Swap vector store

Implement `MemoryStore` interface and inject into `DefaultRAGPipeline`.
