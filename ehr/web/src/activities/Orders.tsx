import { ChevronRight, ClipboardList, Edit3, FileCheck2, Plus, RefreshCw, Send, Stethoscope, UserRound, X, CircleAlert, Check } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Order } from '@app/contracts';
import { groupBy, nameOf, sig, type ViewProps } from '../chartData';
import { formatDay, formatShort, formatTime } from '../format';
import { EpicToolbar, StatusTag, ToolButton, orderStatusLabel, needsCosign, type Accent } from './shared';

const categoryOrder = ['Admission', 'Code Status', 'Diet', 'Activity', 'Nursing', 'IV Fluids & Infusions', 'Medications', 'Labs', 'Imaging', 'Cardiology', 'Consults', 'Therapy', 'Surgery', 'Equipment', 'Referrals', 'Discharge'];
const rank = (category: string) => { const index = categoryOrder.indexOf(category); return index < 0 ? categoryOrder.length : index; };
const accents: Accent[] = ['blue', 'teal', 'green', 'purple', 'gold', 'magenta', 'orange', 'olive'];
const reviewFilters: [string, (order: Order) => boolean][] = [
  ['All', () => true], ['Active', (order) => order.status === 'active'], ['Pended', (order) => order.status === 'pended'],
  ['Signed & held', (order) => order.status === 'signed-held'], ['Completed', (order) => order.status === 'completed'], ['Discontinued', (order) => order.status === 'discontinued'],
];

// One order: name, its details line by line, and Modify / Discontinue on the right
function OrderCard({ title, lines, actions, selected, onSelect, status }: { title: string; lines: string[]; actions?: ReactNode; selected?: boolean; onSelect?: () => void; status?: ReactNode }) {
  return <div className={selected ? 'order-card order-selected' : 'order-card'} onClick={onSelect}>
    <div className="order-card-text"><strong>{title}</strong>{lines.filter(Boolean).map((line, index) => <span key={index}>{line}</span>)}</div>
    <div className="order-card-actions">{status}{actions}</div>
  </div>;
}
// Category heading pill and its orders, as in Manage Orders
function OrderGroup({ title, index, children }: { title: string; index: number; children: ReactNode }) {
  return <section id={`order-group-${title}`} className={`order-group accent-${accents[index % accents.length]}`}><h3 className="epic-pill">{title}</h3>{children}</section>;
}

const orderLines = (order: Order, name: (id: string) => string) => [
  ...order.detail.split(/;\s*/),
  `${order.priority}, ordered ${formatShort(order.orderedAt)} by ${name(order.orderedById)}${order.mode === 'standard' ? '' : ` (${order.mode} order, entered by ${name(order.enteredById)})`}`,
];

// Right-hand order entry: search, the pended order cart, then Sign
function OrderComposer({ pended, name }: { pended: Order[]; name: (id: string) => string }) {
  const [tab, setTab] = useState<'Manage Orders' | 'Order Sets'>('Manage Orders');
  const [signed, setSigned] = useState(false);
  const cart = signed ? [] : pended;
  return <aside className="order-composer">
    <div className="composer-tabs">{(['Manage Orders', 'Order Sets'] as const).map((item) => <button key={item} className={tab === item ? 'composer-tab composer-on' : 'composer-tab'} onClick={() => setTab(item)}>{item}</button>)}<span className="toolbar-spacer" /><button className="epic-link">Options ▾</button></div>
    <EpicToolbar><ToolButton icon={<UserRound size={14} />} label="Providers" /><ToolButton icon={<Stethoscope size={14} />} label="Dx Association" disabled={cart.length === 0} /><ToolButton icon={<Edit3 size={14} />} label="Edit Multiple" disabled={cart.length === 0} /></EpicToolbar>
    <div className="composer-search"><input placeholder={tab === 'Manage Orders' ? 'Place orders, order sets, or pathways' : 'Search order sets'} aria-label="Order search" /><button className="tool-button"><Plus size={14} className="icon-ok" />New</button><button className="tool-button" disabled={cart.length === 0}><CircleAlert size={14} />Next</button></div>
    {cart.length === 0 ? <div className="composer-empty"><ClipboardList size={64} /><span>No Orders</span></div> : <div className="composer-cart">
      {groupBy(cart, (order) => order.category).map(([category, orders]) => <div key={category}><h4>{category}</h4>{orders.map((order) => <OrderCard key={order.id} title={order.display} lines={[order.detail, `Pended by ${name(order.enteredById)} · ${formatShort(order.orderedAt)}`]} actions={<button className="icon-button" aria-label="Remove"><X size={13} /></button>} />)}</div>)}
    </div>}
    <div className="composer-footer"><button className="tool-button" disabled={cart.length === 0}><X size={13} />Remove All</button><span className="toolbar-spacer" /><button className="tool-button" disabled={cart.length === 0}>Sign &amp; Hold</button><button className="tool-button primary" disabled={cart.length === 0} onClick={() => setSigned(true)}><Check size={13} />Sign</button></div>
  </aside>;
}

export function Orders({ chart, practitioners, subtab }: ViewProps) {
  const [sortBy, setSortBy] = useState<'Order Type' | 'Order Date'>('Order Type');
  const [selected, setSelected] = useState<string | null>(null);
  const [released, setReleased] = useState<string[]>([]);
  const [cosigned, setCosigned] = useState<string[]>([]);
  const [discontinued, setDiscontinued] = useState<string[]>([]);
  const [filter, setFilter] = useState('All');
  const name = (id: string) => nameOf(practitioners, id);
  const actions = (order: Order) => discontinued.includes(order.id) ? <StatusTag status="discontinued" label="Discontinue pended" /> : <span className="button-pair"><button>Modify</button><button onClick={(event) => { event.stopPropagation(); setDiscontinued((items) => [...items, order.id]); }}>Discontinue</button></span>;
  const grouped = (orders: Order[]) => sortBy === 'Order Type'
    ? groupBy([...orders].sort((a, b) => rank(a.category) - rank(b.category) || b.orderedAt.localeCompare(a.orderedAt)), (order) => order.category)
    : groupBy([...orders].sort((a, b) => b.orderedAt.localeCompare(a.orderedAt)), (order) => formatDay(order.orderedAt));

  let list: ReactNode;
  let groups: string[] = [];
  if (subtab === 'Active') {
    const sections = grouped(chart.orders.filter((order) => order.status === 'active'));
    groups = sections.map(([title]) => title);
    list = sections.map(([title, orders], index) => <OrderGroup key={title} title={title} index={index}>{orders.map((order) => <OrderCard key={order.id} title={order.display} lines={orderLines(order, name)} selected={selected === order.id} onSelect={() => setSelected(order.id)} actions={actions(order)} />)}</OrderGroup>);
  } else if (subtab === 'Signed & Held') {
    const sections = groupBy(chart.orders.filter((order) => order.status === 'signed-held'), (order) => order.releaseOn ?? 'Unspecified');
    groups = sections.map(([release]) => `Release on: ${release}`);
    list = sections.length === 0 ? <p className="muted-text cr-empty">No signed and held orders.</p> : sections.map(([release, orders], index) => <OrderGroup key={release} title={`Release on: ${release}`} index={index}>
      <div className="order-group-actions">{released.includes(release) ? <StatusTag status="active" label="Released" /> : <button className="tool-button" onClick={() => setReleased((items) => [...items, release])}><Send size={13} />Release {orders.length} Orders</button>}</div>
      {orders.map((order) => <OrderCard key={order.id} title={order.display} lines={orderLines(order, name)} status={<StatusTag status={released.includes(release) ? 'active' : 'signed-held'} label={released.includes(release) ? 'Active' : 'Held'} />} />)}
    </OrderGroup>);
  } else if (subtab === 'Home Meds') {
    const meds = chart.medications.filter((med) => med.kind === 'home');
    groups = ['Prior to Admission Medications'];
    list = <OrderGroup title="Prior to Admission Medications" index={0}>
      <div className="order-group-actions"><span className="muted-text">Last reviewed {chart.encounter ? formatDay(chart.encounter.startedAt) : '—'}</span><button className="tool-button"><FileCheck2 size={13} />Mark as Reviewed</button></div>
      {meds.length === 0 ? <p className="muted-text">No prior to admission medications.</p> : meds.map((med) => <OrderCard key={med.id} title={med.display} lines={[sig(med), med.indication && `Indication: ${med.indication}`, med.comment, `Patient taking: ${med.status === 'active' ? 'Yes' : med.status === 'held' ? 'Held during admission' : 'No'}`]} actions={<span className="button-pair"><button>Modify</button><button>Discontinue</button></span>} />)}
    </OrderGroup>;
  } else if (subtab === 'Cosign/Second Sign') {
    const orders = chart.orders.filter(needsCosign);
    groups = ['Orders Needing Cosign'];
    list = <OrderGroup title="Orders Needing Cosign" index={0}>
      {orders.length === 0 ? <p className="muted-text">No orders need cosign or second sign.</p> : orders.map((order) => <OrderCard key={order.id} title={order.display} lines={[order.detail, `${order.mode[0].toUpperCase()}${order.mode.slice(1)} order from ${name(order.orderedById)}, entered by ${name(order.enteredById)} ${formatShort(order.orderedAt)}`]} status={<StatusTag status={cosigned.includes(order.id) ? 'signed' : 'needs cosign'} label={cosigned.includes(order.id) ? 'Cosigned' : 'Awaiting cosign'} />} actions={order.enteredById.startsWith('nurse') ? undefined : <button onClick={() => setCosigned((items) => [...items, order.id])}>Second Sign</button>} />)}
    </OrderGroup>;
  } else {
    const match = reviewFilters.find(([label]) => label === filter)![1];
    const sections = grouped(chart.orders.filter(match));
    groups = sections.map(([title]) => title);
    list = <>
      <div className="filter-chips" role="group" aria-label="Order status filter">{reviewFilters.map(([label, test]) => <button key={label} className={label === filter ? 'chip-selected' : undefined} aria-pressed={label === filter} onClick={() => setFilter(label)}>{label} <span>{chart.orders.filter(test).length}</span></button>)}</div>
      {sections.map(([title, orders], index) => <OrderGroup key={title} title={title} index={index}>{orders.map((order) => <OrderCard key={order.id} title={order.display} lines={[order.detail, `Ordered ${formatShort(order.orderedAt)} by ${name(order.orderedById)}${order.endedAt ? ` · ended ${formatShort(order.endedAt)}` : ''}`]} status={<StatusTag status={order.status} label={orderStatusLabel[order.status]} />} />)}</OrderGroup>)}
    </>;
  }

  return <div className="orders-layout">
    <div className="orders-main">
      <div className="orders-controls">
        <label>Sort by: <select className="epic-select" value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)}><option>Order Type</option><option>Order Date</option></select></label>
        <label>Go to: <select className="epic-select" value="" onChange={(event) => document.getElementById(`order-group-${event.target.value}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><option value="" disabled>{groups[0] ?? '—'}</option>{groups.map((group) => <option key={group} value={group}>{group}</option>)}</select></label>
        <span className="toolbar-spacer" /><span className="muted-text">{formatTime(new Date().toISOString())}</span>
        <button className="icon-button" aria-label="Refresh orders"><RefreshCw size={15} className="icon-ok" /></button>
      </div>
      <div className="orders-list">{list}</div>
    </div>
    <button className="composer-splitter" aria-label="Order entry"><ChevronRight size={14} /></button>
    <OrderComposer pended={chart.orders.filter((order) => order.status === 'pended')} name={name} />
  </div>;
}
