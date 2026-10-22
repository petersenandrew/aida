import { useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

export function FloatingChartWindow({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const [position, setPosition] = useState({ x: 150, y: 120 });
  const moveWindow = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const start = { x: event.clientX, y: event.clientY, left: position.x, top: position.y };
    const move = (moveEvent: PointerEvent) => setPosition({ x: Math.max(12, start.left + moveEvent.clientX - start.x), y: Math.max(46, start.top + moveEvent.clientY - start.y) });
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  };
  return <section className="floating-chart-window" style={{ left: position.x, top: position.y }} role="dialog" aria-label={title}>
    <header onPointerDown={moveWindow}><strong>{title}</strong><button onPointerDown={(event) => event.stopPropagation()} onClick={onClose} aria-label={`Close ${title}`}>×</button></header>
    <div className="floating-chart-content">{children}</div>
  </section>;
}
