const sidebarUrl = import.meta.env.VITE_SIDEBAR_URL ?? 'http://localhost:5174';

// The sidebar is a separate app. The EHR only hosts it in a frame and passes the patient in context.
export function SidebarFrame({ patientId }: { patientId: string }) {
  return <iframe className="sidebar-frame" title="Sidebar tool" src={`${sidebarUrl}/?patientId=${encodeURIComponent(patientId)}`} />;
}
