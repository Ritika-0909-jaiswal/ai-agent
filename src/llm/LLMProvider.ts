import { GroqProvider } from './GroqProvider.js';
import type { LLMCompletionOptions, LLMMessage } from '../types.js';

export interface LLMProvider {
  complete(messages: LLMMessage[], options?: LLMCompletionOptions): Promise<string>;
}

export function createLLMProvider(): LLMProvider {
  return new GroqProvider();
}
