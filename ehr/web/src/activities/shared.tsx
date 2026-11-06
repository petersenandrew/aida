import { ArrowUpRight, ChevronsDown, ChevronsUp, Inbox, Pencil, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Medication, Note, Order, PatientChart, Report } from '@app/contracts';
import { EmptyState } from '@app/ui';
import { administrationLabel, administrationsFor, groupBy, initialsOf, medicationKindLabel, nameOf, sig, statusTone } from '../chartData';
import { formatDateTime, formatMonthDay, formatShort, formatTime } from '../format';

export function StatusTag({ status, label }: { status: string; label?: string }) {
  return <span className={`status-tag tone-${statusTone(status)}`}>{label ?? status[0].toUpperCase() + status.slice(1).replace('-', ' ')}</span>;
}

export function Empty({ title, detail }: { title: string; detail?: string }) {
  return <EmptyState icon={<Inbox size={22} />} title={title} detail={detail} />;
}

export type Accent = 'blue' | 'teal' | 'purple' | 'magenta' | 'green' | 'olive' | 'gold' | 'orange' | 'red' | 'slate';

// Epic report section: a colored rule down the left and a pill-shaped heading tinted with the
// same color. Used by Summary reports, navigator sections and order groups.
export function EpicSection({ id, title, accent = 'blue', icon, editable = false, right, refresh = false, collapsible = false, startCollapsed = false, children }: {
  id?: string;
  title: string;
  accent?: Accent;
  icon?: ReactNode;
  editable?: boolean;
  right?: ReactNode;
  refresh?: boolean;
  collapsible?: boolean;
  startCollapsed?: boolean;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(!startCollapsed);
  return <section id={id} className={`epic-section accent-${accent}`}>
    <header>
      <h3 className="epic-pill">{icon}{title}{editable && <Pencil size={12} aria-label="Editable" />}</h3>
      <span className="epic-section-right">{right}
        {refresh && <button className="icon-button" aria-label={`Refresh ${title}`} title="Refresh"><RefreshCw size={14} /></button>}
        {collapsible && <button className="icon-button" onClick={() => setOpen(!open)} aria-label={open ? `Collapse ${title}` : `Expand ${title}`} aria-expanded={open}>{open ? <ChevronsUp size={14} /> : <ChevronsDown size={14} />}</button>}
      </span>
    </header>
    {open && children !== undefined && <div className="epic-section-body">{children}</div>}
  </section>;
}

// Blue hyperlink-style button; `external` adds the arrow Epic uses for links that open another activity
export function EpicLink({ children, onClick, external = false }: { children: ReactNode; onClick?: () => void; external?: boolean }) {
  return <button className="epic-link" onClick={onClick}>{external && <ArrowUpRight size={11} />}{children}</button>;
}

// Row of icon + label buttons under a page's sub-tabs
export function EpicToolbar({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`epic-toolbar ${className}`}>{children}</div>;
}
export function ToolButton({ icon, label, disabled = false, onClick, pressed }: { icon?: ReactNode; label: string; disabled?: boolean; onClick?: () => void; pressed?: boolean }) {
  return <button className={pressed ? 'tool-button tool-pressed' : 'tool-button'} disabled={disabled} onClick={onClick} aria-pressed={pressed}>{icon}{label}</button>;
}
export function ToolCheck({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className={checked ? 'tool-check tool-pressed' : 'tool-check'}><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />{label}</label>;
}

// Label/value pairs in Epic's small-gray-label style
export function Fields({ items }: { items: [string, ReactNode][] }) {
  return <dl className="epic-fields">{items.map(([label, value], index) => <div key={index}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>;
}

export type Column<T> = { label: string; render: (row: T) => ReactNode; className?: string };

// List of records with a preview pane for the selected one; stacks vertically when the page is narrow.
export function RecordBrowser<T extends { id: string }>({ rows, columns, detail, group, empty = 'No records', initialSelectedId = null }: {
  rows: T[];
  columns: Column<T>[];
  detail: (row: T) => ReactNode;
  group?: (row: T) => string;
  empty?: string;
  initialSelectedId?: string | null;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  if (rows.length === 0) return <Empty title={empty} />;
  const selected = rows.find((row) => row.id === selectedId) ?? rows[0];
  const groups = group ? groupBy(rows, group) : [['', rows] as [string, T[]]];
  return <div className="record-browser">
    <div className="record-list"><table>
      <thead><tr>{columns.map((column) => <th key={column.label}>{column.label.toUpperCase()}</th>)}</tr></thead>
      {groups.map(([name, items]) => <tbody key={name}>
        {name && <tr className="record-group"><th colSpan={columns.length}>{name} <span>({items.length})</span></th></tr>}
        {items.map((row) => <tr key={row.id} className={row === selected ? 'record-selected' : undefined} tabIndex={0} onClick={() => setSelectedId(row.id)} onKeyDown={(event) => { if (event.key === 'Enter') setSelectedId(row.id); }}>
          {columns.map((column) => <td key={column.label} className={column.className}>{column.render(row)}</td>)}
        </tr>)}
      </tbody>)}
    </table></div>
    <div className="record-detail">{detail(selected)}</div>
  </div>;
}

export type GridCell = { text: string; flag?: string; abnormal?: boolean; title?: string };
export type GridRow = { key: string; label: string; detail?: string; cells: Record<string, GridCell | undefined> };
export type GridSection = { title: string; rows: GridRow[] };
export type GridColumn = { key: string; label: ReactNode };

export const timeColumn = (stamp: string): GridColumn => ({ key: stamp, label: <><span>{formatMonthDay(stamp)}</span><strong>{formatTime(stamp)}</strong></> });

// Flowsheet-style grid: one row per measurement, one column per time; the label column stays put while the grid scrolls.
// Columns run oldest to newest and the grid opens scrolled to the newest. labelsRight puts the label
// column on the right, as Epic's Flowsheet Overview and lab flowsheets do. keepEmpty keeps template
// rows and sections that have no values yet.
export function TimeGrid({ columns, sections, rowHeader = 'Measure', wrap = false, labelsRight = false, keepEmpty = false }: { columns: GridColumn[]; sections: GridSection[]; rowHeader?: string; wrap?: boolean; labelsRight?: boolean; keepEmpty?: boolean }) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [columns.length]);
  if (columns.length === 0 && !keepEmpty) return <Empty title="Nothing documented" />;
  const label = (content: ReactNode, key?: string) => <th key={key} className="time-grid-label">{content}</th>;
  const line = (cells: ReactNode, head: ReactNode) => labelsRight ? <>{cells}{head}</> : <>{head}{cells}</>;
  return <div className="time-grid-scroll" ref={scroller}><table className={`time-grid${wrap ? ' time-grid-wrap' : ''}${labelsRight ? ' time-grid-right' : ''}`}>
    <thead><tr>{line(columns.map((column) => <th key={column.key}>{column.label}</th>), label(rowHeader.toUpperCase()))}</tr></thead>
    {sections.filter((section) => keepEmpty || section.rows.length > 0).map((section) => <tbody key={section.title}>
      {section.title && <tr className="time-grid-section">{line(<td colSpan={Math.max(1, columns.length)} />, label(section.title))}</tr>}
      {section.rows.map((row) => <tr key={row.key}>
        {line(columns.length === 0 ? <td /> : columns.map((column) => {
          const cell = row.cells[column.key];
          return <td key={column.key} className={cell && (cell.flag || cell.abnormal) ? 'cell-abnormal' : undefined} title={cell?.title}>
            {cell && <>{cell.text}{cell.flag && <b className="cell-flag">{cell.flag}</b>}</>}
          </td>;
        }), label(<>{row.label}{row.detail && <small>{row.detail}</small>}</>))}
      </tr>)}
    </tbody>)}
  </table></div>;
}

// Oldest first, for grids that read left to right in time
export const oldestFirst = (stamps: string[]) => [...new Set(stamps)].sort();

export function DetailPane({ title, subtitle, status, meta, children }: { title: string; subtitle?: string; status?: string; meta: [string, ReactNode][]; children?: ReactNode }) {
  return <article className="detail-pane">
    <header><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>{status && <StatusTag status={status} />}</header>
    <dl className="detail-meta">{meta.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {children}
  </article>;
}

// Notes are plain text; lines that start with an upper-case label ("ASSESSMENT/PLAN:") get the label in bold.
export function NoteText({ text }: { text: string }) {
  return <div className="note-text">{text.split('\n').map((line, index) => {
    const match = line.match(/^([A-Z][A-Z0-9 /&(),'’—-]{2,}:)(.*)$/);
    if (!line.trim()) return <br key={index} />;
    return <p key={index}>{match ? <><strong>{match[1]}</strong>{match[2]}</> : line}</p>;
  })}</div>;
}

export function NoteDetail({ note, practitioners }: { note: Note; practitioners: Map<string, string> }) {
  return <DetailPane title={note.type} subtitle={`${note.service} · ${nameOf(practitioners, note.authorId)}`} status={note.status} meta={[['Date of service', formatDateTime(note.createdAt)], ['Author', nameOf(practitioners, note.authorId)], ['Service', note.service]]}>
    <NoteText text={note.text} />
  </DetailPane>;
}

export function ReportDetail({ report, practitioners }: { report: Report; practitioners: Map<string, string> }) {
  return <DetailPane title={report.display} subtitle={report.performer} status={report.status} meta={[['Performed', formatDateTime(report.performedAt)], ['Ordered by', nameOf(practitioners, report.orderedById)], ['Category', report.category]]}>
    {report.measurements.length > 0 && <table className="detail-table"><tbody>{report.measurements.map((item) => <tr key={item.label} className={item.abnormal ? 'cell-abnormal' : undefined}><th>{item.label}</th><td>{item.value}{item.abnormal && <b className="cell-flag">!</b>}</td></tr>)}</tbody></table>}
    <h4>Findings</h4><p className="report-text">{report.findings}</p>
    <h4>Impression</h4><p className="report-text report-impression">{report.impression}</p>
  </DetailPane>;
}

export function MedDetail({ med, chart, practitioners }: { med: Medication; chart: PatientChart; practitioners: Map<string, string> }) {
  const history = administrationsFor(chart, med).slice().reverse();
  return <DetailPane title={med.display} subtitle={sig(med)} status={med.status} meta={[
    ['Type', medicationKindLabel[med.kind]], ['Indication', med.indication || '—'], ['Prescriber', nameOf(practitioners, med.prescriberId)],
    ['Start', formatDateTime(med.startedAt)], ['End', med.endedAt ? formatDateTime(med.endedAt) : '—'], ...(med.comment ? [['Comment', med.comment] as [string, string]] : []),
  ]}>
    {med.kind !== 'home' && <><h4>Administration history ({history.length})</h4>{history.length === 0 ? <p className="muted-text">No administrations recorded.</p> : <table className="detail-table"><thead><tr><th>SCHEDULED</th><th>ACTION</th><th>DOSE</th><th>BY</th></tr></thead><tbody>{history.map((item) => <tr key={item.id}>
      <td>{formatShort(item.scheduledAt)}</td>
      <td><StatusTag status={item.status} label={administrationLabel[item.status]} />{item.administeredAt && item.administeredAt !== item.scheduledAt && <small>at {formatTime(item.administeredAt)}</small>}{item.comment && <small>{item.comment}</small>}</td>
      <td>{item.dose}</td><td title={nameOf(practitioners, item.performerId)}>{item.performerId ? initialsOf(practitioners, item.performerId) : '—'}</td>
    </tr>)}</tbody></table>}</>}
  </DetailPane>;
}

export const orderStatusLabel: Record<Order['status'], string> = { active: 'Active', completed: 'Completed', discontinued: 'Discontinued', pended: 'Pended', 'signed-held': 'Signed & held' };
export const needsCosign = (order: Order) => order.mode !== 'standard' && order.cosignedAt === null;

export function OrderDetail({ order, practitioners }: { order: Order; practitioners: Map<string, string> }) {
  return <DetailPane title={order.display} subtitle={order.category} status={order.status} meta={[
    ['Details', order.detail], ['Priority', order.priority], ['Ordered by', nameOf(practitioners, order.orderedById)], ['Entered by', `${nameOf(practitioners, order.enteredById)}${order.mode === 'standard' ? '' : ` (${order.mode} order)`}`],
    ['Ordered', formatDateTime(order.orderedAt)], ['Ended', order.endedAt ? formatDateTime(order.endedAt) : '—'],
    ...(order.mode !== 'standard' ? [['Cosign', order.cosignedAt ? `Cosigned ${formatDateTime(order.cosignedAt)}` : 'Awaiting cosign'] as [string, string]] : []),
    ...(order.releaseOn ? [['Release on', order.releaseOn] as [string, string]] : []),
    ['Order ID', order.id],
  ]} />;
}
