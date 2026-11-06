import type { DragEvent } from 'react';

export type DockZone = 'center' | 'right';
export type DockRect = { left: number; top: number; width: number; height: number };

// Share of the center pane, from its right edge, that counts as "open in the right pane"
const rightZoneShare = 0.35;

// Drop targets laid over the panes while a tab is dragged. They sit above the sidebar iframe, which
// would otherwise swallow the drag, and preview where the tab will land before it's let go.
export function DockOverlay({ center, compare, previewWidth, zone, isNoop, onZone, onDrop }: {
  center: DockRect;
  // The right pane's content, or null while it's closed
  compare: DockRect | null;
  // How wide the right pane opens when it's closed
  previewWidth: number;
  zone: DockZone | null;
  isNoop: (zone: DockZone) => boolean;
  onZone: (zone: DockZone | null) => void;
  onDrop: (zone: DockZone) => void;
}) {
  const zoneAt = (event: DragEvent<HTMLDivElement>, pane: DockZone): DockZone => (pane === 'right' || event.clientX > center.left + center.width * (1 - rightZoneShare) ? 'right' : 'center');
  const handlers = (pane: DockZone) => ({
    onDragOver: (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      const next = zoneAt(event, pane);
      onZone(isNoop(next) ? null : next);
    },
    onDragLeave: () => onZone(null),
    onDrop: (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      const next = zoneAt(event, pane);
      onZone(null);
      if (!isNoop(next)) onDrop(next);
    },
  });
  const rightPreview: DockRect = compare ?? { left: window.innerWidth - previewWidth, top: center.top, width: previewWidth, height: center.height };
  const preview = zone === 'right' ? rightPreview : zone === 'center' ? center : null;
  return <>
    <div className="dock-target" style={center} {...handlers('center')} />
    {compare && <div className="dock-target" style={compare} {...handlers('right')} />}
    {preview && <div className="dock-preview" style={preview} />}
  </>;
}
