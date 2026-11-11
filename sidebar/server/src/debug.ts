import { NoObjectGeneratedError } from 'ai';
import type { DebugEvent, DebugStep } from '@app/contracts/sidebar';
import { ModelOutputError, ollamaUrl, type ModelClient } from './model';

// When true, view responses carry each step's prompt and output, and /debug/events streams live progress.
export const debugEnabled = process.env.SIDEBAR_SERVER_DEBUG === 'true';

type Listener = (event: DebugEvent) => void;
const listeners = new Set<Listener>();

export function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emit(event: Omit<DebugEvent, 'at' | 'source'>) {
  if (!debugEnabled) return;
  const full: DebugEvent = { at: new Date().toISOString(), source: 'server', ...event };
  for (const listener of listeners) listener(full);
}

// Wraps a model so each call is timed, logged to the terminal, streamed to the debug panel and recorded in steps.
// Calls stop when abortSignal fires, so a view nobody is waiting for doesn't keep the model busy.
export function traced(model: ModelClient, steps: DebugStep[], label: string, patientId: string, requestId: string, abortSignal: AbortSignal): ModelClient {
  return {
    id: model.id,
    generateObject: async (request) => {
      const step = `${requestId}:${request.task}`;
      if (debugEnabled && model.id.startsWith('ollama:')) await reportOllamaLoad(model.id.slice('ollama:'.length), patientId);
      emit({ patientId, kind: 'start', step, message: `${request.task} · ${model.id}` });
      const started = performance.now();
      const base = { task: request.task, model: model.id, cached: false, system: request.system, prompt: [request.cachedPrefix, request.prompt].filter(Boolean).join('\n\n') };
      try {
        // The caller's own signal, if any, stops the call too
        const signal = request.abortSignal ? AbortSignal.any([abortSignal, request.abortSignal]) : abortSignal;
        const result = await model.generateObject({ ...request, abortSignal: signal });
        const done: DebugStep = { ...base, ms: performance.now() - started, ...result.usage, output: result.object };
        record(steps, label, done);
        emit({ patientId, kind: 'done', step, message: `${request.task} · ${Math.round(done.ms)} ms${tokens(done)}` });
        return result;
      } catch (error) {
        if (abortSignal.aborted || request.abortSignal?.aborted) {
          console.log(`[${label}] ${request.task} · ${model.id} · cancelled after ${Math.round(performance.now() - started)} ms`);
          emit({ patientId, kind: 'done', step, message: `${request.task} · cancelled` });
          throw error;
        }
        const rawText = error instanceof NoObjectGeneratedError ? error.text : error instanceof ModelOutputError ? error.rawText : undefined;
        const failed: DebugStep = { ...base, ms: performance.now() - started, rawText, error: error instanceof Error ? error.message : String(error) };
        record(steps, label, failed);
        emit({ patientId, kind: 'error', step, message: `${request.task} failed: ${failed.error}` });
        throw error;
      }
    },
  };
}

// Ollama unloads idle models, and the next call waits while it loads the model back into memory
async function reportOllamaLoad(name: string, patientId: string) {
  const root = ollamaUrl.replace(/\/v1\/?$/, '');
  try {
    const response = await fetch(`${root}/api/ps`);
    const { models } = await response.json() as { models: { name: string }[] };
    if (!models.some((item) => item.name === name)) emit({ patientId, kind: 'info', message: `Ollama is loading ${name} into memory; this call will be slower` });
  } catch {
    emit({ patientId, kind: 'error', message: `Can't reach Ollama at ${root}` });
  }
}

const tokens = (step: DebugStep) => (step.inputTokens !== undefined ? ` · ${step.inputTokens}→${step.outputTokens} tokens${step.cachedInputTokens ? ` (${step.cachedInputTokens} cached)` : ''}` : '');

export function record(steps: DebugStep[], label: string, step: DebugStep) {
  steps.push(step);
  const result = step.cached ? 'cached' : `${Math.round(step.ms)} ms${tokens(step)}`;
  const line = `[${label}] ${step.task} · ${step.model} · ${result}`;
  if (step.error) console.error(`${line} · FAILED: ${step.error}${step.rawText ? `\n  raw model text: ${step.rawText}` : ''}`);
  else console.log(line);
}
