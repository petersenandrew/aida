import { NoObjectGeneratedError } from 'ai';
import type { DebugStep } from '@app/contracts/sidebar';
import { ModelOutputError, type ModelClient } from './model';

// When true, responses carry each step's prompt and output
export const debugEnabled = process.env.SIDEBAR_SERVER_DEBUG === 'true';

// Wraps a model so each call is timed, logged to the terminal and recorded in steps.
// Calls stop when abortSignal fires, so a view nobody is waiting for doesn't keep the model busy.
export function traced(model: ModelClient, steps: DebugStep[], label: string, abortSignal: AbortSignal): ModelClient {
  return {
    id: model.id,
    generateObject: async (request) => {
      const started = performance.now();
      const base = { task: request.task, model: model.id, cached: false, system: request.system, prompt: [request.cachedPrefix, request.prompt].filter(Boolean).join('\n\n') };
      try {
        // The caller's own signal, if any, stops the call too
        const signal = request.abortSignal ? AbortSignal.any([abortSignal, request.abortSignal]) : abortSignal;
        const result = await model.generateObject({ ...request, abortSignal: signal });
        const done: DebugStep = { ...base, ms: performance.now() - started, ...result.usage, output: result.object };
        record(steps, label, done);
        return result;
      } catch (error) {
        if (abortSignal.aborted || request.abortSignal?.aborted) {
          console.log(`[${label}] ${request.task} · ${model.id} · cancelled after ${Math.round(performance.now() - started)} ms`);
          throw error;
        }
        const rawText = error instanceof NoObjectGeneratedError ? error.text : error instanceof ModelOutputError ? error.rawText : undefined;
        const failed: DebugStep = { ...base, ms: performance.now() - started, rawText, error: error instanceof Error ? error.message : String(error) };
        record(steps, label, failed);
        throw error;
      }
    },
  };
}

const tokens = (step: DebugStep) => (step.inputTokens !== undefined ? ` · ${step.inputTokens}→${step.outputTokens} tokens${step.cachedInputTokens ? ` (${step.cachedInputTokens} cached)` : ''}` : '');

export function record(steps: DebugStep[], label: string, step: DebugStep) {
  steps.push(step);
  const result = step.cached ? 'cached' : `${Math.round(step.ms)} ms${tokens(step)}`;
  const line = `[${label}] ${step.task} · ${step.model} · ${result}`;
  if (step.error) console.error(`${line} · FAILED: ${step.error}${step.rawText ? `\n  raw model text: ${step.rawText}` : ''}`);
  else console.log(line);
}
