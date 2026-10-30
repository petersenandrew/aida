import { useEffect, useRef } from 'react';
import type { NurseContext, NurseContextMessage } from '@app/contracts';

const sidebarUrl = import.meta.env.EHR_WEB_SIDEBAR_URL ?? 'http://localhost:5174';
const sidebarOrigin = new URL(sidebarUrl).origin;

// The sidebar is a separate app. The EHR only hosts it in a frame, passes the patient in the URL,
// and posts what the nurse has open so the sidebar can adapt to it.
export function SidebarFrame({ patientId, context }: { patientId: string; context: NurseContext }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const postContext = () => {
    const message: NurseContextMessage = { type: 'aida:nurse-context', context };
    frame.current?.contentWindow?.postMessage(message, sidebarOrigin);
  };
  useEffect(postContext, [context.activity, context.subtab]);
  return <iframe ref={frame} className="sidebar-frame" title="Sidebar" src={`${sidebarUrl}/?patientId=${encodeURIComponent(patientId)}`} onLoad={postContext} />;
}
