import type { ReactNode } from 'react';

export function PageToolbar({ title, children, onClose }: { title: string; children?: ReactNode; onClose?: () => void }) {
  return <div className="page-toolbar">
    <strong>{title}</strong>{children}
    {onClose && <button className="page-toolbar-close" onClick={onClose} aria-label={`Close ${title} window`}>×</button>}
  </div>;
}
