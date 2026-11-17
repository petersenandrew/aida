import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { createProviderRegistry, generateText, Output, streamText, type ModelMessage } from 'ai';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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
  // "json-text" asks for JSON in plain text and checks it against the schema afterwards, instead of
  // constraining generation to the schema. For schemas too large for a provider's structured output
  // (Anthropic compiles the schema into a grammar and rejects large unions).
  format?: 'schema' | 'json-text';
  // Sent before the prompt and cached by providers that support it (Anthropic), so requests that
  // share it, like one patient's chart on every tab, reuse it instead of paying for it again
  cachedPrefix?: string;
  // How hard the model thinks, where the provider supports it (Anthropic)
  effort?: 'none' | 'low' | 'medium' | 'high';
  // With "json-text": called with each element of the answer's top-level array as soon as it has
  // been written, so the caller can show it before the whole answer is done
  onItem?: (item: unknown) => void;
  // Names of this request's answer in the recorded answers (recordings/compose-views.json), most
  // specific first. The stub and demo models replay a recorded answer instead of the fallback.
  replayKeys?: string[];
};

// A real model's answers recorded by "npm run record-views -w @app/sidebar-server", so the stub and
// demo show model-written cards for the views that were recorded, and rule-built ones elsewhere
export const recordingsFile = fileURLToPath(new URL('../recordings/compose-views.json', import.meta.url));
export type Recording = { model: string; recordedAt: string; object: unknown };
const recordings: Record<string, Recording> = existsSync(recordingsFile) ? JSON.parse(readFileSync(recordingsFile, 'utf8')) : {};

function recorded<T>(request: ObjectRequest<T>): T | undefined {
  const recording = request.replayKeys?.map((key) => recordings[key]).find(Boolean);
  const parsed = recording && request.schema.safeParse(recording.object);
  return parsed && parsed.success ? parsed.data : undefined;
}

// Watches streamed JSON text and hands over each element of the first array it meets, once the
// element is complete. Ignores brackets inside strings.
function arrayItems(onItem: (item: unknown) => void) {
  let text = '';
  let scanned = 0;
  let depth = 0;
  let arrayDepth = -1;
  let itemStart = -1;
  let inString = false;
  let escaped = false;
  return (chunk: string) => {
    text += chunk;
    for (; scanned < text.length; scanned++) {
      const char = text[scanned];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === '[' || char === '{') {
        depth++;
        if (char === '[' && arrayDepth < 0) arrayDepth = depth;
        else if (char === '{' && depth === arrayDepth + 1) itemStart = scanned;
      } else if (char === ']' || char === '}') {
        if (char === '}' && depth === arrayDepth + 1 && itemStart >= 0) {
          try {
            onItem(JSON.parse(text.slice(itemStart, scanned + 1)));
          } catch {
            // A malformed element; the full answer is checked when it's done
          }
          itemStart = -1;
        }
        depth--;
      }
    }
  };
}

// A model answer that wasn't the JSON asked for, with the text so the debug panel can show it
export class ModelOutputError extends Error {
  constructor(message: string, readonly rawText: string) {
    super(message);
  }
}

// The JSON object in a model's text answer, which may be wrapped in a ```json fence or a sentence
function parseJsonText(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new ModelOutputError('The model answered without a JSON object', text);
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch (error) {
    throw new ModelOutputError(`The model's JSON didn't parse: ${error instanceof Error ? error.message : String(error)}`, text);
  }
}

export type ObjectResult<T> = { object: T; usage?: { inputTokens?: number; cachedInputTokens?: number; outputTokens?: number } };

export interface ModelClient {
  id: string;
  generateObject<T>(request: ObjectRequest<T>): Promise<ObjectResult<T>>;
}

// Each pipeline step gets its own model: a small one for the discharge stage, a fast capable one for composing the view.
export type SidebarModels = { stage: ModelClient; compose: ModelClient };

// Offline stand-in: answers every request with its recorded answer, or the step's rule-based fallback.
export const stubModel: ModelClient = {
  id: 'stub',
  generateObject: async (request) => ({ object: recorded(request) ?? request.fallback() }),
};

const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) return reject(new DOMException('Cancelled', 'AbortError'));
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => {
    clearTimeout(timer);
    reject(new DOMException('Cancelled', 'AbortError'));
  }, { once: true });
});

// Demo mode's stand-in: the stub's answers, paced like a live model. It "thinks" for a
// moment, then streams the answer's array one element at a time.
export const demoModel: ModelClient = {
  id: 'demo',
  generateObject: async (request) => {
    const { fallback, onItem, abortSignal } = request;
    const object = recorded(request) ?? fallback();
    await pause(1200, abortSignal);
    const items = Object.values(object as object).find(Array.isArray) as unknown[] | undefined;
    if (onItem && items) {
      for (const [index, item] of items.entries()) {
        if (index > 0) await pause(450, abortSignal);
        onItem(item);
      }
    }
    return { object };
  },
};

export const ollamaUrl = process.env.SIDEBAR_SERVER_OLLAMA_URL ?? 'http://127.0.0.1:11434/v1';

// Providers models are picked from, as "<provider>:<model id>". To add one, install its @ai-sdk/* package and list it here.
const registry = createProviderRegistry({
  anthropic: createAnthropic({ apiKey: process.env.SIDEBAR_SERVER_ANTHROPIC_API_KEY }),
  // Local models through Ollama's OpenAI-compatible endpoint, e.g. "ollama:qwen2.5:3b-8k"
  // includeUsage: token counts for streamed answers too, for the debug panel
  ollama: createOpenAICompatible({ name: 'ollama', baseURL: ollamaUrl, supportsStructuredOutputs: true, includeUsage: true }),
});

export function createModelClient(id: string): ModelClient {
  if (id === 'stub') return stubModel;
  const model = registry.languageModel(id as Parameters<typeof registry.languageModel>[0]);
  return {
    id,
    generateObject: async ({ task, system, prompt, schema, abortSignal, format, cachedPrefix, effort, onItem }) => {
      if (format === 'json-text') {
        // "none" turns thinking off: Sonnet 5.5 takes { type: 'between_tools' } for that, other
        // current models { type: 'disabled' } (both only at effort high or below)
        const noThinking = { thinking: id.includes('sonnet-5-5') ? { type: 'between_tools' as const } : { type: 'disabled' as const } };
        const providerOptions = { anthropic: effort === 'none' ? noThinking : effort ? { effort } : {} };
        const messages: ModelMessage[] = [{ role: 'user', content: [
          ...(cachedPrefix ? [{ type: 'text' as const, text: cachedPrefix, providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' as const } } } }] : []),
          { type: 'text' as const, text: prompt },
        ] }];
        let streamedItems = 0;
        const attempt = async () => {
          // Room for thinking as well as the answer: the larger models think before writing
          const call = { model, system, messages, abortSignal, maxOutputTokens: 16000, providerOptions };
          let text: string;
          let usage: Awaited<ReturnType<typeof generateText>>['usage'];
          if (onItem) {
            const stream = streamText(call);
            const push = arrayItems((item) => {
              streamedItems++;
              onItem(item);
            });
            for await (const chunk of stream.textStream) push(chunk);
            [text, usage] = await Promise.all([stream.text, stream.usage]);
          } else {
            ({ text, usage } = await generateText(call));
          }
          const parsed = schema.safeParse(parseJsonText(text));
          if (!parsed.success) throw new ModelOutputError(`The model's JSON didn't match the schema: ${parsed.error.issues.slice(0, 3).map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ')}`, text);
          return { object: parsed.data, usage: { inputTokens: usage.inputTokens, cachedInputTokens: usage.inputTokenDetails?.cacheReadTokens, outputTokens: usage.outputTokens } };
        };
        // Without a schema-constrained grammar a long answer occasionally has a stray character; with
        // the prefix cached, one more try costs little. Not once items have streamed: the caller
        // already has them, and asking again would mean waiting for the whole answer twice.
        try {
          return await attempt();
        } catch (error) {
          if (!(error instanceof ModelOutputError) || streamedItems > 0) throw error;
          console.log(`${task}: ${error.message}; asking again`);
          return await attempt();
        }
      }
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
