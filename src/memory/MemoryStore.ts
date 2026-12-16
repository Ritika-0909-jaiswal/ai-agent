import type { VectorDocument } from '../types.js';

export interface MemoryStore {
  save(document: VectorDocument): Promise<void>;
  search(query: string, limit?: number): Promise<VectorDocument[]>;
  delete(id: string): Promise<void>;
  list(sessionId?: string): Promise<VectorDocument[]>;
}
