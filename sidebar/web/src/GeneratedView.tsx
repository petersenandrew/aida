import { useState, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import type { NurseContext } from '@app/contracts';
import type { ChartSource } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';

export type OpenSource = (location: NurseContext, recordId?: string) => void;
// Renders the source button for one fact, given the record ids it cites
type Cite = (refs: string[]) => ReactNode;
type Tools = { cite: Cite; sources: Record<string, ChartSource>; onOpenSource: OpenSource };

// "2026-10-18T10:30:00" -> "10/18 10:30"
const shortTime = (time: string) => `${time.slice(5, 10).replace('-', '/')} ${time.slice(11, 16)}`;

// Marks a fact charted since the nurse last had this patient open (the server decides, see markNew)
const NewTag = ({ changed }: { changed?: boolean }) => (changed ? <b className="new-tag" title="Charted since you last opened this patient">new</b> : null);

// One renderer per catalog component, drawing the inside of a module card. A new member in
// uiComponentSchema fails the typecheck here until it has one. Every row keeps its text at full
// width with one small source button at the end, so lines stay readable in a narrow sidebar.
const renderers: { [K in UiComponent['type']]: (component: Extract<UiComponent, { type: K }>, tools: Tools) => ReactNode } = {
  note: (component, { cite }) => <div className={`generated-note ${component.tone}`}><p>{component.body}</p>{cite(component.sources)}</div>,
  fields: (component, { cite }) => <ul className="generated-fields">{component.items.map((item, index) => <li key={index} className={item.changed ? 'row changed' : 'row'}>
    <div className="row-text"><span className="field-label">{item.label}</span><span className="field-value">{item.value}</span></div><NewTag changed={item.changed} />{cite(item.sources)}
  </li>)}</ul>,
  checklist: (component, tools) => <Checklist items={component.items} cite={tools.cite} />,
  // Squares two to a row: label, value, and a caption such as the 24-hour range
  metrics: (component, { cite }) => <div className="metric-grid">{component.items.map((item, index) => <div key={index} className={item.abnormal ? 'metric-square abnormal' : 'metric-square'}>
    <span className="metric-head"><span className="metric-label">{item.label}</span>{cite(item.sources)}</span><strong>{item.value}</strong>{item.caption && <small>{item.caption}</small>}
  </div>)}</div>,
  stat: (component, { cite }) => <div className={`stat-tile ${component.tone}`}>
    <strong className="stat-value">{component.value}</strong>{component.caption && <span className="stat-caption">{component.caption}</span>}
    <span className="stat-foot"><NewTag changed={component.changed} />{cite(component.sources)}</span>
  </div>,
  bullets: (component, { cite }) => <ul className="generated-bullets">{component.items.map((item, index) => <li key={index} className={`row ${item.tone}${item.changed ? ' changed' : ''}`}>
    <span className="bullet-dot" aria-hidden /><div className="row-text">{item.text}{item.detail && <small>{item.detail}</small>}</div><NewTag changed={item.changed} />{cite(item.sources)}
  </li>)}</ul>,
  alerts: (component, { cite }) => <ul className="generated-alerts">{component.items.map((item, index) => <li key={index} className={`row ${item.severity}`}>
    <span className="severity" aria-label={`${item.severity} severity`}>{item.severity}</span><span className="row-text">{item.text}</span>{cite(item.sources)}
  </li>)}</ul>,
  trend: (component, { cite }) => <div className="generated-trends">{component.series.map((series, index) => {
    const last = series.points[series.points.length - 1];
    const abnormal = last && (last.value < series.low || last.value > series.high);
    return <div key={index} className="trend-row">
      <div className="trend-label"><span>{series.label}</span><strong className={abnormal ? 'abnormal' : undefined}>{last ? `${last.value} ${series.unit}` : '—'}</strong></div>
      <Sparkline series={series} />
      {cite(series.sources)}
    </div>;
  })}</div>,
  timeline: (component, { cite }) => <ol className="generated-timeline">{component.items.map((item, index) => <li key={index} className={`row ${item.status}${item.changed ? ' changed' : ''}`}>
    <time>{shortTime(item.at).slice(6)}</time><span className="timeline-dot" aria-hidden /><span className="row-text">{item.text}{item.status === 'overdue' && <b className="timeline-flag">overdue</b>}</span><NewTag changed={item.changed} />{cite(item.sources)}
  </li>)}</ol>,
  noteExcerpt: (component, tools) => <div className="generated-excerpts">{component.items.map((item) => <NoteExcerpt key={item.noteId} item={item} tools={tools} />)}</div>,
};

export function ModuleBody({ component, sources, onOpenSource }: { component: UiComponent; sources: Record<string, ChartSource>; onOpenSource: OpenSource }) {
  const cite: Cite = (refs) => <SourceButton sources={refs.map((ref) => sources[ref]).filter(Boolean)} onOpen={onOpenSource} />;
  return (renderers[component.type] as (component: UiComponent, tools: Tools) => ReactNode)(component, { cite, sources, onOpenSource });
}

type ChecklistItem = Extract<UiComponent, { type: 'checklist' }>['items'][number];

// Open items first; done ones fold away behind a count once there are more than a few
function Checklist({ items, cite }: { items: ChecklistItem[]; cite: Cite }) {
  const [showDone, setShowDone] = useState(false);
  const open = items.filter((item) => !item.done);
  const done = items.filter((item) => item.done);
  const fold = done.length > 2 && open.length > 0;
  const row = (item: ChecklistItem, index: number) => <li key={index} className={`row${item.done ? ' done' : ''}${item.changed ? ' changed' : ''}`}>
    <span className="check-mark" aria-label={item.done ? 'Done' : 'Open'}>{item.done ? '✓' : ''}</span><div className="row-text">{item.label}{item.detail && <small>{item.detail}</small>}</div><NewTag changed={item.changed} />{cite(item.sources)}
  </li>;
  return <ul className="generated-checklist">
    {open.map(row)}
    {fold && !showDone ? <li className="checklist-more"><button className="text-button" onClick={() => setShowDone(true)}>✓ {done.length} done · show</button></li> : done.map(row)}
  </ul>;
}

type ExcerptItem = Extract<UiComponent, { type: 'noteExcerpt' }>['items'][number];

// The important lines of a note, with the whole note a click away: inline, or opened in the EHR
function NoteExcerpt({ item, tools }: { item: ExcerptItem; tools: Tools }) {
  const [expanded, setExpanded] = useState(false);
  const source = tools.sources[item.noteId];
  return <article className="note-excerpt">
    <header>{item.heading}</header>
    {item.why && <p className="note-why">{item.why}</p>}
    {expanded && item.fullText ? <p className="note-full">{item.fullText}</p> : <blockquote>{item.excerpt}</blockquote>}
    <div className="note-actions">
      <button className="text-button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>{expanded ? 'Show excerpt' : 'Read whole note'}</button>
      {source ? <button className="text-button" onClick={() => tools.onOpenSource(source.location, source.recordId)} title={`Open ${source.label} in Notes`}>Open in Notes</button> : tools.cite([])}
    </div>
  </article>;
}

// A line chart scaled to fit both the values and the normal range, which is shaded behind it
function Sparkline({ series }: { series: Extract<UiComponent, { type: 'trend' }>['series'][number] }) {
  const values = series.points.map((point) => point.value);
  const top = Math.max(series.high, ...values);
  const bottom = Math.min(series.low, ...values);
  const span = top - bottom || 1;
  const width = 120;
  const height = 32;
  const y = (value: number) => height - 2 - ((value - bottom) / span) * (height - 4);
  const x = (index: number) => (series.points.length === 1 ? width / 2 : (index / (series.points.length - 1)) * width);
  const line = series.points.map((point, index) => `${x(index).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
  const last = series.points.length - 1;
  const lastAbnormal = values[last] < series.low || values[last] > series.high;
  return <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={`${series.label}: ${values.join(', ')} ${series.unit}; normal ${series.low} to ${series.high}`}>
    <rect className="sparkline-range" x={0} y={y(series.high)} width={width} height={Math.max(0, y(series.low) - y(series.high))} />
    <polyline className="sparkline-line" points={line} />
    <circle className={lastAbnormal ? 'sparkline-dot abnormal' : 'sparkline-dot'} cx={x(last)} cy={y(values[last])} r={2.5} />
  </svg>;
}

const placeName = (location: NurseContext) => [location.activity, location.subtab].filter(Boolean).join(' › ');

// One small button per fact that opens where it came from in the EHR. Facts whose records live in
// several places show a count and open a short list. A fact whose citations didn't match the chart
// is flagged rather than hidden.
function SourceButton({ sources, onOpen }: { sources: ChartSource[]; onOpen: OpenSource }) {
  const [listOpen, setListOpen] = useState(false);
  if (sources.length === 0) return <span className="source-missing" title="The AI didn't cite a chart record for this. Check it against the chart." aria-label="No source">!</span>;
  const places = new Map<string, { location: NurseContext; labels: string[]; recordIds: string[] }>();
  for (const source of sources) {
    const place = placeName(source.location);
    const entry = places.get(place) ?? { location: source.location, labels: [], recordIds: [] };
    entry.labels.push(source.label);
    if (source.recordId) entry.recordIds.push(source.recordId);
    places.set(place, entry);
  }
  // A place with exactly one selectable record opens on that record
  const open = ({ location, recordIds }: { location: NurseContext; recordIds: string[] }) => onOpen(location, recordIds.length === 1 ? recordIds[0] : undefined);
  const list = [...places];
  if (list.length === 1) {
    const [place, entry] = list[0];
    return <button className="source-button" onClick={() => open(entry)} title={`Open ${place}\n${entry.labels.join('\n')}`} aria-label={`Open ${place}`}><ExternalLink size={11} /></button>;
  }
  return <span className="source-menu">
    <button className="source-button" onClick={() => setListOpen(!listOpen)} aria-expanded={listOpen} title={`From ${list.length} places in the chart`}><ExternalLink size={11} /><small>{list.length}</small></button>
    {listOpen && <span className="source-popover" role="menu">{list.map(([place, entry]) => <button key={place} role="menuitem" onClick={() => { setListOpen(false); open(entry); }} title={entry.labels.join('\n')}>{place}</button>)}</span>}
  </span>;
}
