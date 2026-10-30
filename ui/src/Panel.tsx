import type { ReactNode } from 'react';

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel">
    <div className="panel-heading"><h2>{title}</h2><button aria-label={`Collapse ${title}`}>⌄</button></div>
    {children}
  </section>;
}

export function TabbedPanel({ children }: { children: ReactNode }) {
  return <section className="panel tabbed-panel">{children}</section>;
}
