export function EmptyState({ icon, title, detail }: { icon: string; title: string; detail?: string }) {
  return <div className="empty-state"><span>{icon}</span><p>{title}</p>{detail && <small>{detail}</small>}</div>;
}
