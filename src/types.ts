export interface ResearchQuery {
  query: string;
  maxSources?: number;
  depth?: 'quick' | 'standard' | 'deep';
}

export interface ResearchPlanStep {
  id: string;
  title: string;
  searchQueries: string[];
  rationale: string;
}

export interface ResearchPlan {
  query: string;
  objective: string;
  steps: ResearchPlanStep[];
  createdAt: string;
}

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface ExtractedSource {
  id: string;
  url: string;
  title: string;
  content: string;
  summary: string;
  fetchedAt: string;
}

export interface ResearchNote {
  id: string;
  sessionId: string;
  stepId?: string;
  type: 'plan' | 'search' | 'extract' | 'synthesis' | 'finding';
  content: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface Citation {
  index: number;
  sourceId: string;
  url: string;
  title: string;
}

export interface ResearchReport {
  sessionId: string;
  query: string;
  executiveSummary: string;
  findings: string[];
  detailedAnalysis: string;
  citations: Citation[];
  generatedAt: string;
}

export interface ResearchSession {
  id: string;
  query: ResearchQuery;
  status: 'pending' | 'planning' | 'searching' | 'extracting' | 'synthesizing' | 'completed' | 'failed';
  plan?: ResearchPlan;
  sources: ExtractedSource[];
  notes: ResearchNote[];
  report?: ResearchReport;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentMessage {
  id: string;
  from: string;
  to: string | '*';
  type: string;
  payload: unknown;
  timestamp: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  execute: (input: Record<string, unknown>) => Promise<unknown>;
}

export interface VectorDocument {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  embedding?: number[];
}

export interface RAGQueryResult {
  documents: VectorDocument[];
  answer?: string;
}

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMCompletionOptions {
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}
