import { useEffect, useRef, useState } from 'react';
import type { DebugEvent, DebugStep } from '@app/contracts/sidebar';
import { useDebugLog } from './debugLog';

// Live log from the moment the sidebar opens, then the details of the latest request's steps.
// Only rendered when SIDEBAR_SERVER_DEBUG=true.
export function DebugPanel({ steps }: { steps: DebugStep[] | undefined }) {
  const events = useDebugLog();
  const running = runningSteps(events);
  const now = useTicker(running.size > 0);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [events]);

  return <details className="debug-panel" open>
    <summary>Debug{running.size > 0 && ` · ${running.size} running`}</summary>
    <ol className="debug-log" ref={list}>
      {events.map((event, index) => <li key={index} className={`debug-event ${event.kind}`}>
        <time>{new Date(event.at).toLocaleTimeString([], { hour12: false })}</time>
        <span className="debug-source">{event.source}</span>
        <span>
          {event.message}
          {event.kind === 'start' && event.step && running.has(event.step) && ` · running ${Math.floor((now - Date.parse(event.at)) / 1000)} s`}
        </span>
      </li>)}
    </ol>
    {steps && <>
      <h3>Latest request · {steps.length} steps · {Math.round(steps.reduce((sum, step) => sum + step.ms, 0))} ms</h3>
      {steps.map((step, index) => <details key={index} className={step.error ? 'debug-step failed' : 'debug-step'}>
        <summary>
          <b>{step.task}</b> {step.model} · {step.cached ? 'cached' : `${Math.round(step.ms)} ms`}
          {step.inputTokens !== undefined && ` · ${step.inputTokens}→${step.outputTokens} tokens`}
          {step.error && ' · failed'}
        </summary>
        {step.error && <Section title="Error" text={step.error} />}
        {step.rawText && <Section title="Raw model text" text={step.rawText} />}
        {step.output !== undefined && <Section title="Output" text={JSON.stringify(step.output, null, 2)} />}
        {step.system && <Section title="System prompt" text={step.system} />}
        {step.prompt && <Section title="Prompt" text={prettyJson(step.prompt)} />}
      </details>)}
    </>}
  </details>;
}

// Steps that have started but not yet finished or failed
function runningSteps(events: DebugEvent[]) {
  const running = new Set<string>();
  for (const event of events) {
    if (!event.step) continue;
    if (event.kind === 'start') running.add(event.step);
    else running.delete(event.step);
  }
  return running;
}

// Re-renders every second while something is running, so elapsed times count up
function useTicker(active: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

function Section({ title, text }: { title: string; text: string }) {
  return <><h4>{title}</h4><pre>{text}</pre></>;
}

// Prompts are JSON today, but they're free text to the model, so show them as-is if they aren't
function prettyJson(text: string) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
