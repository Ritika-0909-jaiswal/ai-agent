import { Pinecone } from '@pinecone-database/pinecone';
import Groq from 'groq-sdk';

// Initialize Pinecone and Groq raw SDKs
const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY! });
const index = pc.index(process.env.PINECONE_INDEX_NAME!);
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

export async function executeGroqRag(userQuestion: string): Promise<string> {
    try {
        // 1. Convert user question into a vector using the SAME model as ingestion
        const embeddingResult = await pc.inference.embed({
            model: 'multilingual-e5-large',
            inputs: [userQuestion]
        });
        const queryVector = (embeddingResult.data[0] as any).values;

        if (!queryVector) throw new Error("Failed to generate query vector.");

        // 2. Search Pinecone for the top 2 matching paragraphs
        const pineconeResponse = await index.query({
            vector: queryVector,
            topK: 2,
            includeMetadata: true
        });

        if (!pineconeResponse.matches || pineconeResponse.matches.length === 0) {
            return "No matching documents found in the knowledge base.";
        }

        // 3. Extract the original text out of the metadata safely
        const contextText = pineconeResponse.matches
            .map(match => (match.metadata as any)?.text || '')
            .filter(text => text !== '')
            .join("\n\n");

        console.log(`Retrieved Context from Pinecone:\n"${contextText}"\n`);

        // 4. Construct a strict open-book instruction prompt
        const systemPrompt = `
      You are a precise, factual AI assistant. Answer the user's question using ONLY the factual context blocks provided below.
      If the context does not contain the answer, say "I don't have enough verified information to answer this safely."
      Do not make up facts.

      [CONSTRAINED CONTEXT]
      ${contextText}
      [END CONTEXT]
    `;

        // 5. Fire chat completion to Groq using a blazing fast Llama model
        const chatResponse = await groq.chat.completions.create({
            model: "llama-3.3-70b-versatile",
            temperature: 0.1, // Keeps it factual
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userQuestion }
            ]
        });

        return chatResponse.choices[0].message.content || 'No response generated.';

    } catch (error) {
        console.error("Groq RAG Error:", error);
        throw error;
    }
}