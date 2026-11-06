import type { ReactNode } from 'react';
import { Activity, ChartLine, ChevronDown, Clock, FileText, Gauge, Info, List, ListChecks, ListTree, Lock, Pin, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import type { UiComponent } from '@app/sidebar-catalog';

const icons: Record<UiComponent['type'], LucideIcon> = {
  note: Info, fields: List, checklist: ListChecks, metrics: Activity, stat: Gauge, bullets: ListTree, alerts: TriangleAlert, trend: ChartLine, timeline: Clock, noteExcerpt: FileText,
};

// Danger accent for content the nurse should act on
const isUrgent = (component: UiComponent | null) => {
  if (!component) return false;
  if (component.type === 'note') return component.tone === 'warning';
  if (component.type === 'alerts') return component.items.some((item) => item.severity === 'high');
  if (component.type === 'timeline') return component.items.some((item) => item.status === 'overdue');
  if (component.type === 'metrics') return component.items.some((item) => item.abnormal);
  if (component.type === 'stat') return component.tone === 'critical';
  if (component.type === 'bullets') return component.items.some((item) => item.tone === 'critical');
  return false;
};

// One module: a header with its controls, and its content. Pin keeps it on top of this page, lock on
// top of every page; remove takes it off this page. A stat is a half-width square tile.
export function ModuleCard({ title, about, component, pinned, locked, collapsed, status, onPin, onLock, onCollapse, onRemove, children }: {
  title: string;
  // What the module answers, which the model regenerates it from
  about: string;
  component: UiComponent | null;
  pinned: boolean;
  locked: boolean;
  collapsed: boolean;
  // Shown instead of content while it loads or when it couldn't
  status?: string;
  onPin: () => void;
  onLock: () => void;
  onCollapse: () => void;
  onRemove: () => void;
  children?: ReactNode;
}) {
  const Icon = component ? icons[component.type] : Info;
  const classes = ['module-card', component?.type === 'stat' && 'tile', pinned && 'pinned', locked && 'locked', isUrgent(component) && 'urgent', collapsed && 'collapsed'].filter(Boolean).join(' ');
  return <section className={classes} aria-label={title}>
    <header className="module-header">
      <button className="module-title" onClick={onCollapse} aria-expanded={!collapsed} title={`${about}

${collapsed ? 'Click to expand' : 'Click to collapse'}`}>
        <ChevronDown size={13} className="module-chevron" />
        <Icon size={13} className="module-icon" />
        <h3>{title}</h3>
      </button>
      <div className="module-actions">
        <button className={pinned ? 'module-action on' : 'module-action'} onClick={onPin} aria-pressed={pinned} title={pinned ? 'Unpin from this page' : 'Pin to the top of this page'}><Pin size={13} /></button>
        <button className={locked ? 'module-action on' : 'module-action'} onClick={onLock} aria-pressed={locked} title={locked ? 'Unlock' : 'Lock to the top of every page'}><Lock size={13} /></button>
        <button className="module-action" onClick={onRemove} title="Remove from this page"><X size={13} /></button>
      </div>
    </header>
    {!collapsed && <div className="module-body">{status ? <p className="module-status">{status}</p> : children}</div>}
  </section>;
}
