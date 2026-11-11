import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, Maximize2, Minimize2 } from 'lucide-react';
import type { NurseContext } from '@app/contracts';
import type { ChartSource } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import type { Marks } from './useMarks';

export type OpenSource = (location: NurseContext, recordId?: string) => void;
type Of<K extends UiComponent['type']> = Extract<UiComponent, { type: K }>;
// Another card on screen, for links between cards
export type CardRef = { module: string; title: string; refs: string[] };
export type Tools = {
  sources: Record<string, ChartSource>;
  onOpenSource: OpenSource;
  // The chart's "now", as "YYYY-MM-DD", so "today" matches the demo data
  today: string;
  checks: Marks;
  // Updates the nurse cleared from an updates summary
  cleared: Marks;
  cards: CardRef[];
  focusCard: (module: string) => void;
};

// ── Time formats, from chart times like "2026-10-31T09:41:00" (no zone) ──
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const weekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export const clock = (time: string) => {
  const [hour, minute] = time.slice(11, 16).split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
};
const monthDay = (date: string) => `${months[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`;
// "today 9:41 AM" on the chart's day, otherwise "Oct 30, 9:41 AM"
export const stamp = (time: string, today: string) => `${time.slice(0, 10) === today ? 'today' : `${monthDay(time)},`} ${clock(time)}`;
// Calendar dates are whole days, so their math is done in UTC
const dayNumber = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 864e5;
const dateOf = (day: number) => new Date(day * 864e5).toISOString().slice(0, 10);

// ── Sources ──
const placeName = (location: NurseContext) => [location.activity, location.subtab].filter(Boolean).join(' › ');

// The places in the EHR some records live, each opening there (on the record when it's the only one)
function placesOf(refs: string[], sources: Record<string, ChartSource>) {
  const places = new Map<string, { location: NurseContext; recordIds: string[]; labels: string[] }>();
  for (const ref of refs) {
    const source = sources[ref];
    if (!source) continue;
    const name = placeName(source.location);
    const entry = places.get(name) ?? { location: source.location, recordIds: [], labels: [] };
    if (source.recordId) entry.recordIds.push(source.recordId);
    entry.labels.push(source.label);
    places.set(name, entry);
  }
  return [...places].map(([name, entry]) => ({ name, ...entry, recordId: entry.recordIds.length === 1 ? entry.recordIds[0] : undefined }));
}

// The card's footer: every place its facts came from
export function SourceFooter({ component, sources, onOpenSource }: { component: UiComponent; sources: Record<string, ChartSource>; onOpenSource: OpenSource }) {
  const places = placesOf(component.items.flatMap((item) => item.sources), sources);
  if (places.length === 0) return null;
  return <footer className="card-source">
    Source:{' '}
    {places.map((place, index) => <Fragment key={place.name}>
      {index > 0 && ', '}
      <button className="link-button" onClick={() => onOpenSource(place.location, place.recordId)} title={place.labels.join('\n')}>{place.name}</button>
    </Fragment>)}
    <ArrowUpRight size={12} aria-hidden />
  </footer>;
}

// Flags a fact whose citations didn't match the chart, rather than hiding it
const Unsourced = ({ refs }: { refs: string[] }) => (refs.length ? null : <span className="source-missing" title="The AI didn't cite a chart record for this. Check it against the chart." aria-label="No source">!</span>);
const Updated = ({ changed }: { changed?: boolean }) => (changed ? <span className="updated-tag" title="Charted since you last opened this patient">Updated</span> : null);
const rowClass = (base: string, changed?: boolean) => (changed ? `${base} changed` : base);

// "**37.8 °C to 37.2 °C**" -> bold
const withBold = (text: string) => text.split(/\*\*(.+?)\*\*/g).map((part, index) => (index % 2 ? <b key={index}>{part}</b> : part));

// ── One renderer per catalog component. A new member in uiComponentSchema fails the typecheck here until it has one. ──
const renderers: { [K in UiComponent['type']]: (component: Of<K>, tools: Tools) => ReactNode } = {
  infoRow: (component) => <div className="info-rows">
    {component.columns && <div className="info-row info-head"><span>{component.columns[0]}</span><span>{component.columns[1]}</span></div>}
    {component.items.map((item, index) => <div key={index} className={rowClass('info-row', item.changed)}>
      <span className="info-label">{item.label}<Unsourced refs={item.sources} /></span>
      <span className="info-value">
        <strong>{item.value || 'Not available'}</strong>
        {item.detail && <small>{item.detail}</small>}
        {item.status && <span className={`status-dot ${item.status.tone}`}>{item.status.label}</span>}
      </span>
    </div>)}
  </div>,

  list: (component) => {
    const List = component.ordered ? 'ol' : 'ul';
    return <List className={component.ordered ? 'card-list ordered' : 'card-list'}>{component.items.map((item, index) => <li key={index} className={rowClass(`list-item ${item.tone ?? 'neutral'}`, item.changed)}>
      <div className="list-text">
        <span>{item.text}<Unsourced refs={item.sources} /></span>
        {item.details?.map((line, lineIndex) => <small key={lineIndex}>{line}</small>)}
      </div>
      <Updated changed={item.changed} />
    </li>)}</List>;
  },

  metricGrid: (component, tools) => <MetricGrid items={component.items} tools={tools} />,

  textBlock: (component, tools) => <TextBlock component={component} tools={tools} />,

  checklist: (component, { checks }) => <ul className="card-checklist">{component.items.map((item, index) => {
    const ticked = checks.has(component.module, item.label);
    const done = item.done || ticked;
    return <li key={index} className={rowClass(done ? 'check-item done' : 'check-item', item.changed)}>
      <button className="check-circle" onClick={() => checks.toggle(component.module, item.label)} disabled={item.done} aria-pressed={done}
        title={item.done ? 'Done in the chart' : ticked ? 'Untick (only in the sidebar)' : 'Tick off in the sidebar. This does not change the chart.'}>
        {done && <Check size={11} strokeWidth={3} />}
      </button>
      <div className="check-text">
        <span>{item.label}<Unsourced refs={item.sources} /></span>
        {(item.detail || ticked) && <small>{item.detail ?? 'Ticked off in the sidebar'}</small>}
      </div>
      <Updated changed={item.changed} />
    </li>;
  })}</ul>,

  tracker: (component, { today }) => <Tracker items={component.items} today={today} />,
  calendar: (component, { today }) => <Calendar items={component.items} today={today} />,
};

export function ModuleBody({ component, tools }: { component: UiComponent; tools: Tools }) {
  return (renderers[component.type] as (component: UiComponent, tools: Tools) => ReactNode)(component, tools);
}

// Short paragraphs, each linking to where it came from: the card on screen that shows the same
// record, or else its place in the EHR. In an "updates" summary, following a link clears that update.
function TextBlock({ component, tools }: { component: Of<'textBlock'>; tools: Tools }) {
  const clears = component.category === 'updates';
  const shown = component.items.filter((item) => !(clears && tools.cleared.has(component.module, item.text)));
  if (shown.length === 0) return <p className="caught-up">You're all caught up.</p>;
  return <div className="text-block">{shown.map((item) => {
    const card = tools.cards.find((other) => other.module !== component.module && other.refs.some((ref) => item.sources.includes(ref)));
    const follow = (open: () => void) => () => {
      open();
      if (clears) tools.cleared.add(component.module, item.text);
    };
    return <div key={item.text} className={rowClass('text-paragraph', item.changed)}>
      <p>{withBold(item.text)}<Unsourced refs={item.sources} /></p>
      {card ? <button className="link-button small" onClick={follow(() => tools.focusCard(card.module))} title={clears ? 'Show this card and clear the update' : 'Show this card'}>{card.title} <ArrowRight size={10} aria-hidden /></button>
        : placesOf(item.sources, tools.sources).map((place) => <button key={place.name} className="link-button small" onClick={follow(() => tools.onOpenSource(place.location, place.recordId))} title={place.labels.join('\n')}>{place.name} <ArrowRight size={10} aria-hidden /></button>)}
    </div>;
  })}</div>;
}

// Tiles two to a row. Expanding one fills the card with that value and a chart of its readings.
function MetricGrid({ items, tools }: { items: Of<'metricGrid'>['items']; tools: Tools }) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const open = expanded === null ? null : items[expanded];
  if (open) {
    const [place] = placesOf(open.sources, tools.sources);
    return <div className={['metric-tile', 'expanded', open.abnormal && 'abnormal', open.changed && 'changed'].filter(Boolean).join(' ')}>
      <div className="metric-reading"><strong>{open.value}</strong>{open.unit && <span>{open.unit}</span>}</div>
      <span className="metric-name">{open.label}</span>
      {open.at && <small>Measured {stamp(open.at, tools.today)}</small>}
      {open.trend ? <MetricChart trend={open.trend} unit={open.unit} today={tools.today} /> : <p className="chart-empty">No earlier readings to chart.</p>}
      {place && <button className="link-button small" onClick={() => tools.onOpenSource(place.location, place.recordId)}>Open in {place.name} <ArrowRight size={10} aria-hidden /></button>}
      <button className="tile-open" onClick={() => setExpanded(null)} aria-label="Back to all metrics" title="Back to all metrics"><Minimize2 size={11} /></button>
    </div>;
  }
  return <div className="metric-tiles">{items.map((item, index) => <div key={index} className={['metric-tile', item.abnormal && 'abnormal', item.changed && 'changed'].filter(Boolean).join(' ')}>
    <div className="metric-reading"><strong>{item.value}</strong>{item.unit && <span>{item.unit}</span>}</div>
    <span className="metric-name">{item.label}<Unsourced refs={item.sources} /></span>
    {item.at && <small>Measured {clock(item.at)}</small>}
    {/* Placeholder for a per-metric icon */}
    <span className="tile-shape" aria-hidden />
    <button className="tile-open" onClick={() => setExpanded(index)} title="Expand" aria-label={`Expand ${item.label}`}><Maximize2 size={11} /></button>
  </div>)}</div>;
}

// Readings over time against the normal range, shaded behind the line
function MetricChart({ trend, unit, today }: { trend: NonNullable<Of<'metricGrid'>['items'][number]['trend']>; unit?: string; today: string }) {
  const width = 300;
  const height = 120;
  const pad = { top: 10, right: 10, bottom: 22, left: 34 };
  const values = trend.points.map((point) => point.value);
  const top = Math.max(trend.high, ...values);
  const bottom = Math.min(trend.low, ...values);
  const span = top - bottom || 1;
  const x = (index: number) => pad.left + (trend.points.length === 1 ? 0.5 : index / (trend.points.length - 1)) * (width - pad.left - pad.right);
  const y = (value: number) => pad.top + (1 - (value - bottom) / span) * (height - pad.top - pad.bottom);
  const outside = (value: number) => value < trend.low || value > trend.high;
  const first = trend.points[0];
  const last = trend.points[trend.points.length - 1];
  return <svg className="metric-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${values.join(', ')} ${unit ?? ''}; normal ${trend.low} to ${trend.high}`}>
    <rect className="chart-range" x={pad.left} width={width - pad.left - pad.right} y={y(trend.high)} height={Math.max(0, y(trend.low) - y(trend.high))} />
    {[trend.low, trend.high].map((value) => <text key={value} className="chart-tick" x={pad.left - 6} y={y(value) + 3} textAnchor="end">{value}</text>)}
    <polyline className="chart-line" points={trend.points.map((point, index) => `${x(index)},${y(point.value)}`).join(' ')} />
    {trend.points.map((point, index) => <circle key={point.at} className={outside(point.value) ? 'chart-dot abnormal' : 'chart-dot'} cx={x(index)} cy={y(point.value)} r={3}><title>{`${point.value} ${unit ?? ''} · ${stamp(point.at, today)}`}</title></circle>)}
    <text className="chart-tick" x={pad.left} y={height - 6}>{stamp(first.at, today)}</text>
    <text className="chart-tick" x={width - pad.right} y={height - 6} textAnchor="end">{stamp(last.at, today)}</text>
  </svg>;
}

// Done / total as a ring of segments, for a checklist's corner
export function ProgressRing({ done, total }: { done: number; total: number }) {
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const gap = total > 1 ? 4 : 0;
  const segment = circumference / Math.max(total, 1) - gap;
  return <div className="progress-ring" role="img" aria-label={`${done} of ${total} done`}>
    <svg viewBox="0 0 48 48" aria-hidden>
      {Array.from({ length: total }, (_, index) => <circle key={index} cx={24} cy={24} r={radius} className={index < done ? 'ring-done' : 'ring-open'}
        strokeDasharray={`${segment} ${circumference - segment}`} strokeDashoffset={-index * (segment + gap)} />)}
    </svg>
    <span><b>{done}</b>/{total}</span>
  </div>;
}

// Steps along a line: done ones ticked, the current one ringed, pending ones grey. It scrolls
// sideways when the steps don't fit, starting with the current step near the middle.
function Tracker({ items, today }: { items: Of<'tracker'>['items']; today: string }) {
  const scroller = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const box = scroller.current;
    const current = box?.querySelector<HTMLElement>('.step.current');
    if (box && current) box.scrollLeft = current.offsetLeft - (box.clientWidth - current.offsetWidth) / 2;
  }, []);
  return <ol className="tracker" ref={scroller}>{items.map((item, index) => <li key={index} className={rowClass(`step ${item.state}`, item.changed)}>
    <span className="step-node" aria-label={item.state}>{item.state === 'done' ? <Check size={11} strokeWidth={3} /> : index + 1}</span>
    <span className="step-label">{item.label}<Unsourced refs={item.sources} /></span>
    {item.status && <small>{item.status}</small>}
    {item.at && <small>{item.planned ? 'Planned ' : ''}{stamp(item.at, today).replace(/^today/, 'Today')}</small>}
  </li>)}</ol>;
}

// A week of days to browse; days with events have a dot, today is ringed, and the selected day's
// events are listed below. Opens on the next day with events, or today.
function Calendar({ items, today }: { items: Of<'calendar'>['items']; today: string }) {
  const dates = new Set(items.map((item) => item.date));
  const first = [...dates].sort().find((date) => date >= today) ?? today;
  const [selected, setSelected] = useState(first);
  // Weeks start on Sunday; day 0 of the epoch was a Thursday
  const weekStart = (date: string) => dayNumber(date) - ((dayNumber(date) + 4) % 7);
  const [start, setStart] = useState(() => weekStart(first));
  const days = Array.from({ length: 7 }, (_, index) => dateOf(start + index));
  const events = items.filter((item) => item.date === selected).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  const shown = days[3];
  return <div className="calendar">
    <div className="calendar-head">
      <span>{months[Number(shown.slice(5, 7)) - 1]} {shown.slice(0, 4)}</span>
      <button className="icon-button" onClick={() => setStart(start - 7)} aria-label="Previous week"><ChevronLeft size={14} /></button>
      <button className="icon-button" onClick={() => setStart(start + 7)} aria-label="Next week"><ChevronRight size={14} /></button>
    </div>
    <div className="day-strip" role="listbox" aria-label="Days">{days.map((date) => <button key={date} role="option" aria-selected={date === selected}
      className={['day-pill', date === selected && 'selected', date === today && 'today', dates.has(date) && 'has-events'].filter(Boolean).join(' ')}
      onClick={() => setSelected(date)} title={`${monthDay(date)}${date === today ? ' (today)' : ''}${dates.has(date) ? ' · has events' : ''}`}>
      <span className="day-dot" aria-hidden />
      <b>{Number(date.slice(8, 10))}</b>
      <small>{weekdays[new Date(dayNumber(date) * 864e5).getUTCDay()]}</small>
    </button>)}</div>
    {events.length === 0 ? <p className="calendar-empty">Nothing on {monthDay(selected)}.</p>
      : <ul className="event-list">{events.map((item, index) => <li key={index} className={rowClass('event', item.changed)}>
        <div><span>{item.title}<Unsourced refs={item.sources} /></span>{item.detail && <small>{item.detail}</small>}</div>
        {item.time && <time>{clock(`${item.date}T${item.time}`)}</time>}
      </li>)}</ul>}
  </div>;
}
