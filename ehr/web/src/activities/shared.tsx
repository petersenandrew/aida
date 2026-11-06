import { Inbox } from 'lucide-react';
import { useState, type ReactNode } from 'react';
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

// Section heading inside a page, with an optional count and actions on the right
export function SectionHeader({ title, count, children }: { title: string; count?: number; children?: ReactNode }) {
  return <div className="section-header"><h3>{title}{count !== undefined && <span className="section-count">{count}</span>}</h3>{children}</div>;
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
export function TimeGrid({ columns, sections, rowHeader = 'Measure', wrap = false }: { columns: GridColumn[]; sections: GridSection[]; rowHeader?: string; wrap?: boolean }) {
  if (columns.length === 0) return <Empty title="Nothing documented" />;
  return <div className="time-grid-scroll"><table className={wrap ? 'time-grid time-grid-wrap' : 'time-grid'}>
    <thead><tr><th className="time-grid-label">{rowHeader.toUpperCase()}</th>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead>
    {sections.filter((section) => section.rows.length > 0).map((section) => <tbody key={section.title}>
      {section.title && <tr className="time-grid-section"><th className="time-grid-label">{section.title}</th><td colSpan={columns.length} /></tr>}
      {section.rows.map((row) => <tr key={row.key}>
        <th className="time-grid-label">{row.label}{row.detail && <small>{row.detail}</small>}</th>
        {columns.map((column) => {
          const cell = row.cells[column.key];
          return <td key={column.key} className={cell && (cell.flag || cell.abnormal) ? 'cell-abnormal' : undefined} title={cell?.title}>
            {cell && <>{cell.text}{cell.flag && <b className="cell-flag">{cell.flag}</b>}</>}
          </td>;
        })}
      </tr>)}
    </tbody>)}
  </table></div>;
}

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
