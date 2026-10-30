import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { createProviderRegistry, generateText, Output } from 'ai';
import type { z } from 'zod';

// The one seam between the sidebar pipeline and any AI model. Each pipeline step asks for a
// structured object and supplies a deterministic fallback. Callers validate every result.
export type ObjectRequest<T> = {
  task: string;
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  fallback: () => T;
  // Stops the model call when the sidebar stops waiting for the view
  abortSignal?: AbortSignal;
};

export type ObjectResult<T> = { object: T; usage?: { inputTokens?: number; outputTokens?: number } };

export interface ModelClient {
  id: string;
  generateObject<T>(request: ObjectRequest<T>): Promise<ObjectResult<T>>;
}

// Each pipeline step gets its own model: a small one for the discharge stage, a fast capable one for composing the view.
export type SidebarModels = { stage: ModelClient; compose: ModelClient };

// Offline stand-in: answers every request with the step's rule-based fallback.
const stubModel: ModelClient = {
  id: 'stub',
  generateObject: async (request) => ({ object: request.fallback() }),
};

export const ollamaUrl = process.env.SIDEBAR_SERVER_OLLAMA_URL ?? 'http://127.0.0.1:11434/v1';

// Providers models are picked from, as "<provider>:<model id>". To add one, install its @ai-sdk/* package and list it here.
const registry = createProviderRegistry({
  anthropic: createAnthropic({ apiKey: process.env.SIDEBAR_SERVER_ANTHROPIC_API_KEY }),
  // Local models through Ollama's OpenAI-compatible endpoint, e.g. "ollama:qwen2.5:3b-8k"
  ollama: createOpenAICompatible({ name: 'ollama', baseURL: ollamaUrl, supportsStructuredOutputs: true }),
});

export function createModelClient(id: string): ModelClient {
  if (id === 'stub') return stubModel;
  const model = registry.languageModel(id as Parameters<typeof registry.languageModel>[0]);
  return {
    id,
    generateObject: async ({ task, system, prompt, schema, abortSignal }) => {
      const { output, usage } = await generateText({ model, system, prompt, abortSignal, output: Output.object({ schema, name: task }) });
      return { object: output, usage: { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens } };
    },
  };
}

export function createSidebarModels(): SidebarModels {
  const stage = process.env.SIDEBAR_SERVER_STAGE_MODEL ?? 'stub';
  const compose = process.env.SIDEBAR_SERVER_COMPOSE_MODEL ?? 'stub';
  console.log(`Sidebar models: stage=${stage} compose=${compose}`);
  return { stage: createModelClient(stage), compose: createModelClient(compose) };
}
