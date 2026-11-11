import { useEffect, useRef, useState } from 'react';
import { Layers, Lock, MoreHorizontal, Pin, X } from 'lucide-react';
import { categoryLabels, type Category, type UiComponent } from '@app/sidebar-catalog';
import { ModuleBody, ProgressRing, SourceFooter, stamp, type Tools } from './GeneratedView';

type Controls = {
  pinned: boolean;
  locked: boolean;
  onPin: () => void;
  onLock: () => void;
  onStack: () => void;
  onRemove: () => void;
};

// One module in its card: category, title and when it was last charted, a status pill or progress
// ring, the component, and where it came from. Its color comes from its category, and a yellow glow
// marks a card with something charted since the nurse last looked.
export function ModuleCard({ id, title, about, component, tools, status, ...controls }: Controls & {
  // For links that scroll to this card
  id: string;
  title: string;
  // What the module answers, which the model regenerates it from
  about: string;
  component: UiComponent | null;
  tools: Tools;
  // Shown instead of content while it loads or when it couldn't
  status?: string;
}) {
  const changed = Boolean(component?.items.some((item) => item.changed));
  const category = component?.category ?? 'discharge';
  const checklist = component?.type === 'checklist' ? component : null;
  const done = checklist ? checklist.items.filter((item) => item.done || tools.checks.has(checklist.module, item.label)).length : 0;
  return <section id={`card-${id}`} className={['module-card', `cat-${category}`, changed && 'changed'].filter(Boolean).join(' ')} aria-label={title}>
    <header className="card-header">
      <div className="card-heading" title={about}>
        <span className="card-category">{categoryLabels[category]}</span>
        <h3>{title}</h3>
        <span className="card-updated">
          {component?.updatedAt ? `Updated ${stamp(component.updatedAt, tools.today)}` : status ?? ' '}
          {controls.locked && <Lock size={10} aria-label="Locked to every page" />}
          {controls.pinned && <Pin size={10} aria-label="Pinned to this page" />}
        </span>
      </div>
      <div className="card-corner">
        {checklist ? <ProgressRing done={done} total={checklist.items.length} />
          : component?.status && <span className={`status-pill ${component.status.tone}`}>{component.status.label}</span>}
        <CardMenu {...controls} />
      </div>
    </header>
    {component ? <>
      <div className="card-body"><ModuleBody component={component} tools={tools} /></div>
      <SourceFooter component={component} sources={tools.sources} onOpenSource={tools.onOpenSource} />
    </> : <p className="module-status">{status}</p>}
  </section>;
}

// Pin, lock, stack and remove, behind one button until the design places them
function CardMenu({ pinned, locked, onPin, onLock, onStack, onRemove }: Controls) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const act = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return <div className="card-menu" ref={menu}>
    <button className="icon-button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Module options"><MoreHorizontal size={16} /></button>
    {open && <div className="menu-popover" role="menu">
      <button role="menuitem" onClick={act(onPin)}><Pin size={13} /> {pinned ? 'Unpin from this page' : 'Pin to this page'}</button>
      <button role="menuitem" onClick={act(onLock)}><Lock size={13} /> {locked ? 'Unlock' : 'Lock to every page'}</button>
      <button role="menuitem" onClick={act(onStack)}><Layers size={13} /> Move to the stack</button>
      <button role="menuitem" onClick={act(onRemove)}><X size={13} /> Remove from this page</button>
    </div>}
  </div>;
}

// A stacked card, like a pass in a wallet: only its top edge shows, and clicking it brings it back
export function StackedCard({ title, category, updated, onOpen }: { title: string; category: Category; updated?: string; onOpen: () => void }) {
  return <button className={`stacked-card cat-${category}`} onClick={onOpen} title="Bring back to the list">
    <span className="card-category">{categoryLabels[category]}</span>
    <span className="stacked-title">{title}</span>
    {updated && <small>{updated}</small>}
  </button>;
}
