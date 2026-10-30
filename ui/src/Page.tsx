import type { ReactNode } from 'react';
import { PageToolbar } from './PageToolbar';

// A page: its toolbar, sub-tabs and content sit together on one background, so the toolbar reads as part of the page.
export function Page({ title, toolbar, subtabs, onClose, children }: { title: string; toolbar?: ReactNode; subtabs?: ReactNode; onClose?: () => void; children: ReactNode }) {
  return <section className="page">
    <PageToolbar title={title} onClose={onClose}>{toolbar}</PageToolbar>
    {subtabs}
    {children}
  </section>;
}
