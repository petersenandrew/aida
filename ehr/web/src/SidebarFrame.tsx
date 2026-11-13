import { useEffect, useRef } from 'react';
import { openSourceMessageSchema, type NurseContext, type NurseContextMessage } from '@app/contracts';

const sidebarUrl = import.meta.env.EHR_WEB_SIDEBAR_URL ?? 'http://localhost:5174';
const sidebarOrigin = new URL(sidebarUrl).origin;

// The sidebar is a separate app. The EHR only hosts it in a frame, passes the patient in the URL,
// and posts what the nurse has open so the sidebar can adapt to it. The sidebar can ask the EHR to
// open the tab a fact came from.
// In demo mode the sidebar shows rule-built views instead of calling a model.
export function SidebarFrame({ patientId, context, demo = false, onOpenSource }: { patientId: string; context: NurseContext; demo?: boolean; onOpenSource: (location: NurseContext, recordId?: string) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const postContext = () => {
    const message: NurseContextMessage = { type: 'aida:nurse-context', context };
    frame.current?.contentWindow?.postMessage(message, sidebarOrigin);
  };
  useEffect(postContext, [context.activity, context.subtab]);
  useEffect(() => {
    // Only this frame's sidebar may navigate the EHR
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== sidebarOrigin || event.source !== frame.current?.contentWindow) return;
      const parsed = openSourceMessageSchema.safeParse(event.data);
      if (parsed.success) onOpenSource(parsed.data.location, parsed.data.recordId);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onOpenSource]);
  return <iframe ref={frame} className="sidebar-frame" title="Sidebar" src={`${sidebarUrl}/?patientId=${encodeURIComponent(patientId)}${demo ? '&demo=1' : ''}`} onLoad={postContext} />;
}
