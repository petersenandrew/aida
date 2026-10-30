import type { z } from 'zod';

// The one seam between the sidebar pipeline and any AI model. Each pipeline step asks for a
// structured object and supplies a deterministic fallback; adapters for hosted or offline models
// implement generateObject and are picked with SIDEBAR_SERVER_MODEL. Callers validate every result.
export type ObjectRequest<T> = {
  task: string;
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  fallback: () => T;
};

export interface ModelClient {
  generateObject<T>(request: ObjectRequest<T>): Promise<T>;
}

// Offline stand-in: answers every request with the step's rule-based fallback.
const stubModel: ModelClient = {
  generateObject: async (request) => request.fallback(),
};

const models: Record<string, () => ModelClient> = {
  stub: () => stubModel,
};

export function createModelClient(name = process.env.SIDEBAR_SERVER_MODEL ?? 'stub'): ModelClient {
  const create = models[name];
  if (!create) throw new Error(`Unknown SIDEBAR_SERVER_MODEL "${name}". Available: ${Object.keys(models).join(', ')}`);
  return create();
}
