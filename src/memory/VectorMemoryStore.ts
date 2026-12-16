import { config } from '../config/index.js';
import type { VectorDocument } from '../types.js';
import type { MemoryStore } from './MemoryStore.js';

/**
 * In-memory vector store stub with cosine similarity.
 * Swap for Pinecone, Qdrant, Chroma, or pgvector in production.
 */
export class VectorMemoryStore implements MemoryStore {
  private documents: VectorDocument[] = [];

  async save(document: VectorDocument): Promise<void> {
    const existing = this.documents.findIndex((d) => d.id === document.id);
    const doc = {
      ...document,
      embedding: document.embedding ?? this.hashEmbed(document.content),
    };

    if (existing >= 0) {
      this.documents[existing] = doc;
    } else {
      this.documents.push(doc);
    }
  }

  async search(query: string, limit = 5): Promise<VectorDocument[]> {
    const queryEmbedding = this.hashEmbed(query);

    return [...this.documents]
      .map((doc) => ({
        doc,
        score: this.cosineSimilarity(queryEmbedding, doc.embedding ?? []),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ doc }) => doc);
  }

  async delete(id: string): Promise<void> {
    this.documents = this.documents.filter((d) => d.id !== id);
  }

  async list(sessionId?: string): Promise<VectorDocument[]> {
    if (!sessionId) return [...this.documents];
    return this.documents.filter((d) => d.metadata.sessionId === sessionId);
  }

  /** Deterministic pseudo-embedding for demo; replace with real embeddings API */
  private hashEmbed(text: string): number[] {
    const dims = Math.min(config.vector.dimensions, 256);
    const vector = new Array<number>(dims).fill(0);

    for (let i = 0; i < text.length; i++) {
      const charCode = text.charCodeAt(i);
      vector[i % dims] += charCode / 255;
    }

    const magnitude = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0)) || 1;
    return vector.map((v) => v / magnitude);
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    const len = Math.min(a.length, b.length);
    let dot = 0;
    let magA = 0;
    let magB = 0;

    for (let i = 0; i < len; i++) {
      dot += a[i]! * b[i]!;
      magA += a[i]! * a[i]!;
      magB += b[i]! * b[i]!;
    }

    const denom = Math.sqrt(magA) * Math.sqrt(magB);
    return denom === 0 ? 0 : dot / denom;
  }
}
