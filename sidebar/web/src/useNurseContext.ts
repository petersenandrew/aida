import { useEffect, useState } from 'react';
import { nurseContextMessageSchema, type NurseContext } from '@app/contracts';
import { logDebug } from './debugLog';

export const ehrOrigin = new URL(import.meta.env.SIDEBAR_WEB_EHR_URL ?? 'http://localhost:5173').origin;

// The tab to start on before the EHR says otherwise. ?activity=Notes&subtab=All%20Notes opens the
// sidebar on that tab without the EHR, for screenshots and testing.
const params = new URLSearchParams(location.search);
const initialContext: NurseContext = { activity: params.get('activity') ?? 'Summary', subtab: params.get('subtab') || null };

// The EHR posts the nurse's current activity into this frame; ignore anything else.
export function useNurseContext() {
  const [context, setContext] = useState<NurseContext>(initialContext);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== ehrOrigin) return;
      const parsed = nurseContextMessageSchema.safeParse(event.data);
      if (!parsed.success) return;
      logDebug('info', `EHR tab: ${[parsed.data.context.activity, parsed.data.context.subtab].filter(Boolean).join(' / ')}`);
      setContext((current) => (current.activity === parsed.data.context.activity && current.subtab === parsed.data.context.subtab ? current : parsed.data.context));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  return context;
}
