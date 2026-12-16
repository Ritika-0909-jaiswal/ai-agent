import { config } from '../config/index.js';
import type { LLMCompletionOptions, LLMMessage } from '../types.js';
import type { LLMProvider } from './LLMProvider.js';

export class GroqProvider implements LLMProvider {
  async complete(messages: LLMMessage[], options: LLMCompletionOptions = {}): Promise<string> {
    const body: Record<string, unknown> = {
      model: config.llm.model,
      max_tokens: options.maxTokens ?? 4096,
      temperature: options.temperature ?? 0.3,
      messages,
    };

    if (options.jsonMode) {
      body.response_format = { type: 'json_object' };
    }

    const response = await fetch(`${config.llm.baseUrl}/openai/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llm.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(config.research.requestTimeoutMs),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Groq API error (${response.status}): ${errorText}`);
    }

    const data = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
    };

    const text = data.choices[0]?.message?.content;
    if (!text) {
      throw new Error('Empty response from Groq');
    }

    return text;
  }
}
