import type { ReactNode } from 'react';

export function SummaryBar({ label, children }: { label: string; children: ReactNode }) {
  return <div className="summary-bar"><strong>{label}</strong><span>{children}</span></div>;
}
