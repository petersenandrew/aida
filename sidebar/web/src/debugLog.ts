import { useEffect, useState, useSyncExternalStore } from 'react';
import { debugEventSchema, type DebugEvent } from '@app/contracts/sidebar';

// Live debug log shared by the sidebar's hooks and the debug panel: browser-side events plus the
// server's stream for this patient. Kept to the latest 200 lines.
let events: DebugEvent[] = [];
const listeners = new Set<() => void>();

function push(event: DebugEvent) {
  events = [...events.slice(-199), event];
  for (const listener of listeners) listener();
}

export function logDebug(kind: DebugEvent['kind'], message: string, step?: string) {
  push({ at: new Date().toISOString(), source: 'sidebar', kind, message, step });
}

export function useDebugLog() {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => events);
}

// Follows the server's event stream, reconnecting after server restarts. Returns null until the
// server answers, then whether debug is on.
export function useDebugStream(patientId: string | null) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const connect = async () => {
      while (!controller.signal.aborted) {
        try {
          const response = await fetch('/api/sidebar/debug/events', { signal: controller.signal });
          if (response.status === 404) {
            setEnabled(false);
            return;
          }
          // Anything else that isn't a stream (e.g. the dev proxy while the server restarts) is retried
          if (response.ok && response.body) {
            setEnabled(true);
            const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
            let buffer = '';
            for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
              buffer += chunk.value;
              const lines = buffer.split('\n');
              buffer = lines.pop() ?? '';
              for (const line of lines) {
                const event = debugEventSchema.safeParse(JSON.parse(line));
                if (event.success && (!event.data.patientId || event.data.patientId === patientId)) push(event.data);
              }
            }
            logDebug('error', 'Lost connection to the sidebar server; reconnecting');
          }
        } catch {
          if (controller.signal.aborted) return;
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    };
    void connect();
    return () => controller.abort();
  }, [patientId]);
  return enabled;
}
