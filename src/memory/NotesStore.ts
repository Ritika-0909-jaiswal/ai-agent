import fs from 'fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/index.js';
import type { ResearchNote, ResearchSession } from '../types.js';

export class NotesStore {
  constructor(private readonly baseDir = config.storage.notesDir) {}

  async ensureDir(): Promise<void> {
    await fs.mkdir(this.baseDir, { recursive: true });
  }

  async saveNote(note: ResearchNote): Promise<void> {
    await this.ensureDir();
    const filePath = path.join(this.baseDir, `${note.sessionId}.jsonl`);
    await fs.appendFile(filePath, JSON.stringify(note) + '\n', 'utf-8');
  }

  async loadNotes(sessionId: string): Promise<ResearchNote[]> {
    const filePath = path.join(this.baseDir, `${sessionId}.jsonl`);
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      return content
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as ResearchNote);
    } catch {
      return [];
    }
  }
}

export class SessionStore {
  constructor(private readonly baseDir = config.storage.sessionsDir) {}

  async ensureDir(): Promise<void> {
    await fs.mkdir(this.baseDir, { recursive: true });
  }

  async save(session: ResearchSession): Promise<void> {
    await this.ensureDir();
    const filePath = path.join(this.baseDir, `${session.id}.json`);
    await fs.writeFile(filePath, JSON.stringify(session, null, 2), 'utf-8');
  }

  async load(sessionId: string): Promise<ResearchSession | null> {
    const filePath = path.join(this.baseDir, `${sessionId}.json`);
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      return JSON.parse(content) as ResearchSession;
    } catch {
      return null;
    }
  }

  async list(): Promise<ResearchSession[]> {
    await this.ensureDir();
    const files = await fs.readdir(this.baseDir);
    const sessions: ResearchSession[] = [];

    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const content = await fs.readFile(path.join(this.baseDir, file), 'utf-8');
      sessions.push(JSON.parse(content) as ResearchSession);
    }

    return sessions.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
}

export function createNote(
  sessionId: string,
  type: ResearchNote['type'],
  content: string,
  metadata?: Record<string, unknown>,
  stepId?: string
): ResearchNote {
  return {
    id: uuidv4(),
    sessionId,
    stepId,
    type,
    content,
    metadata,
    createdAt: new Date().toISOString(),
  };
}
