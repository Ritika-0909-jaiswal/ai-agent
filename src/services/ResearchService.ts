import { z } from 'zod';
import Groq from 'groq-sdk';
import { config } from '../config/index.js';
import { Pinecone } from '@pinecone-database/pinecone';

interface SummaryPayload {
  query: string;
  type: string | undefined;
  data: any;
  fallbackAnswer?: unknown;
}

const researchQuerySchema = z.object({
  query: z.string().min(3, 'Query must be at least 3 characters'),
  maxSources: z.number().int().min(1).max(20).optional(),
});

export class ResearchService {
  private llmProvider: Groq;
  private pc: Pinecone;
  private index: any;

  constructor() {
    this.llmProvider = new Groq({
      apiKey: config?.llm?.apiKey || process.env.GROQ_API_KEY,
    });

    const rawPineconeKey = (config?.pinecone?.apiKey || process.env.PINECONE_API_KEY) ?? '';
    // const pineconeApiKey = rawPineconeKey.trim().replace(/^['"]|['"]$/g, '');
    if (!rawPineconeKey) {
      throw new Error('PINECONE_API_KEY environment variable is required for RAG search.');
    }

    const indexName = config.pinecone.indexName || process.env.PINECONE_INDEX_NAME?.trim();
    if (!indexName) {
      throw new Error('PINECONE_INDEX_NAME environment variable is required for RAG search.');
    }

    console.log('[Pinecone] Initializing modern vector connection client...');
    this.pc = new Pinecone({ apiKey: rawPineconeKey });
    this.index = this.pc.index(indexName);
  }

  validateQuery(body: any): string {
    const parsed = researchQuerySchema.parse(body);
    return parsed.query;
  }

  async executeRagSearch(userQuestion: string): Promise<string> {
    try {
      const embeddingResult = await this.pc.inference.embed({
        model: 'llama-text-embed-v2',
        inputs: [userQuestion],
        parameters: { inputType: 'query' }
      });
      const queryVector = (embeddingResult.data?.[0] as any)?.values;

      const pineconeResponse = await this.index.query({
        vector: queryVector,
        topK: 2,
        includeMetadata: true,
      });

      const contextText = pineconeResponse.matches
        ?.map((match: any) => match.metadata?.text || '')
        .filter((text: string) => text !== '')
        .join("\n\n") || '';

      const systemPrompt = `
        You are a precise, factual AI assistant. Answer the user's question using ONLY the factual context blocks provided below.
        If the context does not contain the answer, say "I don't have enough verified information to answer this safely."
        
        [CONSTRAINED CONTEXT]
        ${contextText}
        [END CONTEXT]
      `;

      const chatResponse = await this.llmProvider.chat.completions.create({
        model: config?.llm?.model || "llama-3.3-70b-versatile",
        temperature: 0.1,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userQuestion }
        ]
      });

      return chatResponse.choices[0].message.content || 'No response generated.';

    } catch (error: any) {
      console.error("Deep exception caught inside ResearchService RAG query chain:", error?.message || error);
      throw error;
    }
  }

  async generateLLMSummary({ query, type, data, fallbackAnswer }: SummaryPayload): Promise<string> {
    if (!type || !data) {
      return typeof fallbackAnswer === 'string' && fallbackAnswer.trim().length > 0
        ? fallbackAnswer
        : 'No text summary generated.';
    }

    const systemPrompt = `
    You are the Pawgram AI Assistant. Your task is to synthesize raw database JSON context into a friendly, natural, and concise human summary that directly answers the user's query.
    
    CRITICAL FORMATTING RULES:
    
    1. If the context type is 'user':
       - If they have NO pets: State that they are a Pawgram user. 
         * Example: "ABC is a Pawgram user."
       - If they HAVE pets: State that they are a Pawgram user and pet parent, listing the count and each pet's name followed immediately by its type in parentheses.
         * Example: "ABC is a Pawgram user and pet parent who has 5 pets: pet1 (dog), pet2 (cat), pet3 (rat), pet4 (bird), pet5 (camel)."
    
    2. If the context type is 'pet':
       - State that the pet is a [type] and Pawgram pet, name their parent, and list any other sibling pets owned by that parent with their types in parentheses.
         * Example: "Pet121 is a Pawgram pet. Their parent is ABC. ABC also has 4 other pets: pet1 (dog), pet2 (cat), pet3 (rat), pet4 (camel)."
    
    Additional Guidelines:
    - Always extract the pet's 'type' field (like dog, cat, rat, bird, camel) from the JSON context to put inside the parentheses. If a type is completely missing, omit the parentheses for that specific pet.
    - Keep your response limited to these structural formats. Do not include markdown headers, bullet points, or raw JSON syntax symbols.
  `;

    try {
      const response = await this.llmProvider.chat.completions.create({
        model: config?.llm?.model || 'llama3-8b-8192',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `DATA_TYPE: ${type}\nDATABASE_JSON: ${JSON.stringify(data)}\nQUERY: ${query}` }
        ],
        temperature: 0.0
      });

      return response.choices[0]?.message?.content?.trim() || 'No text summary generated.';
    } catch (error) {
      console.error('Groq LLM Summary generation failed, dropping back to fallback text:', error);
      return typeof fallbackAnswer === 'string' ? fallbackAnswer : 'No text summary generated.';
    }
  }

  async searchWeb(queryText: string): Promise<any> {
    let databaseKeyword = queryText.trim();

    try {
      const extractionResponse = await this.llmProvider.chat.completions.create({
        model: "llama-3.3-70b-versatile",
        temperature: 0.0, 
        messages: [
          {
            role: "system",
            content: `You are an AI data parser. Extract ONLY the primary search keyword, person's name, or pet's name from the user's natural language sentence. 
            Do not include punctuation, filler words like "tell me about", "user", "who is", or explanation. 
            Example 1: "Tell me about user ritika" -> Reply only with: ritika
            Example 2: "who is tommy?" -> Reply only with: tommy`
          },
          { role: "user", content: queryText }
        ]
      });

      const extractedKeyword = extractionResponse.choices[0]?.message?.content?.trim();
      if (extractedKeyword && extractedKeyword.length > 0) {
        databaseKeyword = extractedKeyword;
      }
    } catch (llmErr) {
      console.warn("Groq extraction failed, falling back to original query text:", llmErr);
    }

    // Now send the clean keyword straight to your backend search wrapper
    const response = await fetch('http://localhost:3001/api/ai/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query: databaseKeyword })
    });

    if (!response.ok) {
      throw new Error(`Backend search failed: ${response.status}`);
    }

    return await response.json();
  }
}