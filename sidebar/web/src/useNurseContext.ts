import { useEffect, useState } from 'react';
import { nurseContextMessageSchema, type NurseContext } from '@app/contracts';

const ehrOrigin = import.meta.env.VITE_EHR_ORIGIN ?? 'http://localhost:5173';

// The EHR posts the nurse's current activity into this frame; ignore anything else.
export function useNurseContext() {
  const [context, setContext] = useState<NurseContext>({ activity: 'Summary', subtab: null });
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== ehrOrigin) return;
      const parsed = nurseContextMessageSchema.safeParse(event.data);
      if (!parsed.success) return;
      setContext((current) => (current.activity === parsed.data.context.activity && current.subtab === parsed.data.context.subtab ? current : parsed.data.context));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  return context;
}
