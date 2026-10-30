import { FileImage } from 'lucide-react';
import type { Encounter, Observation, PatientChart, Report } from '@app/contracts';
import { SummaryBar } from '@app/ui';
import { byNewest, chartNow, flagOf, formatRange, formatValue, groupBy, labs, medicationKindLabel, nameOf, sig, type ViewProps } from '../chartData';
import { formatDay, formatDateTime, formatShort } from '../format';
import { DetailPane, MedDetail, NoteDetail, OrderDetail, RecordBrowser, ReportDetail, StatusTag, orderStatusLabel } from './shared';

type LabRow = { id: string; at: string; name: string; summary: string; status: string; items?: Observation[]; report?: Report };

const reportCategory: Record<string, Report['category']> = { Micro: 'microbiology', Imaging: 'imaging', Cardiology: 'cardiology', Procedures: 'procedure', Surgeries: 'surgery' };

// Lab panels grouped by collection time, plus pathology reports, newest first
function labRows(chart: PatientChart): LabRow[] {
  const panels = groupBy(labs(chart), (item) => `${item.panel}|${item.effectiveAt}`).map(([key, items]) => {
    const abnormal = items.filter((item) => flagOf(item));
    return {
      id: key, at: items[0].effectiveAt, name: items[0].panel, items, status: abnormal.length ? 'abnormal' : 'final',
      summary: items.length === 1 ? `${formatValue(items[0])} ${items[0].unit}` : abnormal.length ? `${abnormal.length} of ${items.length} abnormal: ${abnormal.map((item) => item.code.display).join(', ')}` : `${items.length} components, all in range`,
    };
  });
  const pathology = chart.reports.filter((report) => report.category === 'pathology').map((report) => ({ id: report.id, at: report.performedAt, name: report.display, summary: report.impression.split('\n')[0], status: report.status, report }));
  return [...panels, ...pathology].sort(byNewest((row) => row.at));
}

function EncounterDetail({ encounter, chart, practitioners }: { encounter: Encounter; chart: PatientChart; practitioners: Map<string, string> }) {
  const within = (stamp: string) => stamp >= encounter.startedAt && (!encounter.endedAt || stamp <= encounter.endedAt);
  const notes = encounter.status === 'planned' ? [] : chart.notes.filter((note) => within(note.createdAt));
  const reports = encounter.status === 'planned' ? [] : chart.reports.filter((report) => within(report.performedAt));
  return <DetailPane title={`${encounter.type} — ${encounter.department}`} subtitle={encounter.reason} status={encounter.status} meta={[
    ['Provider', nameOf(practitioners, encounter.providerId)], ['Location', encounter.room], ['Start', formatDateTime(encounter.startedAt)], ['End', encounter.endedAt ? formatDateTime(encounter.endedAt) : '—'],
  ]}>
    <h4>Notes ({notes.length})</h4>
    {notes.length === 0 ? <p className="muted-text">No notes for this encounter.</p> : <ul className="detail-list">{notes.map((note) => <li key={note.id}><strong>{note.type}</strong> · {nameOf(practitioners, note.authorId)}<small>{formatShort(note.createdAt)}</small></li>)}</ul>}
    <h4>Results and procedures ({reports.length})</h4>
    {reports.length === 0 ? <p className="muted-text">None.</p> : <ul className="detail-list">{reports.map((report) => <li key={report.id}><strong>{report.display}</strong><small>{formatShort(report.performedAt)} · {report.status}</small></li>)}</ul>}
  </DetailPane>;
}

export function ChartReview({ chart, practitioners, subtab }: ViewProps) {
  const name = (id: string | null) => nameOf(practitioners, id);
  const bar = (detail: string, count: number) => <SummaryBar label={subtab}>{detail} · {count} record{count === 1 ? '' : 's'}</SummaryBar>;

  if (subtab === 'Encounters') {
    const rows = [...chart.encounters].sort(byNewest((item) => item.startedAt));
    return <>{bar('All encounters, including scheduled visits', rows.length)}<RecordBrowser key={subtab} rows={rows} columns={[
      { label: 'Date', render: (row) => formatDay(row.startedAt) },
      { label: 'Type', render: (row) => <><strong>{row.type}</strong><small>{row.department}</small></> },
      { label: 'Provider', render: (row) => name(row.providerId) },
      { label: 'Reason', render: (row) => row.reason, className: 'cell-clamp' },
      { label: 'Status', render: (row) => <StatusTag status={row.status} /> },
    ]} detail={(row) => <EncounterDetail encounter={row} chart={chart} practitioners={practitioners} />} /></>;
  }
  if (subtab === 'Notes') {
    return <>{bar('Clinical notes across encounters', chart.notes.length)}<RecordBrowser key={subtab} rows={chart.notes} columns={[
      { label: 'Date', render: (row) => formatShort(row.createdAt) },
      { label: 'Type', render: (row) => <><strong>{row.type}</strong><small>{row.service}</small></> },
      { label: 'Author', render: (row) => name(row.authorId) },
      { label: 'Status', render: (row) => <StatusTag status={row.status} /> },
    ]} detail={(row) => <NoteDetail note={row} practitioners={practitioners} />} /></>;
  }
  if (subtab === 'Labs') {
    const rows = labRows(chart);
    return <>{bar('Lab panels and pathology by collection time', rows.length)}<RecordBrowser key={subtab} rows={rows} columns={[
      { label: 'Collected', render: (row) => formatShort(row.at) },
      { label: 'Test', render: (row) => <strong>{row.name}</strong> },
      { label: 'Result', render: (row) => row.summary, className: 'cell-clamp' },
      { label: 'Status', render: (row) => <StatusTag status={row.status} /> },
    ]} detail={(row) => row.report ? <ReportDetail report={row.report} practitioners={practitioners} /> : <DetailPane title={row.name} status={row.status} meta={[['Collected', formatDateTime(row.at)], ['Collected by', name(row.items![0].performerId)]]}>
      <table className="detail-table"><thead><tr><th>COMPONENT</th><th>VALUE</th><th>REFERENCE</th></tr></thead><tbody>{row.items!.map((item) => <tr key={item.id} className={flagOf(item) ? 'cell-abnormal' : undefined}><th>{item.code.display}</th><td>{formatValue(item)} {item.unit}{flagOf(item) && <b className="cell-flag">{flagOf(item)}</b>}</td><td>{formatRange(item)}</td></tr>)}</tbody></table>
    </DetailPane>} /></>;
  }
  if (subtab in reportCategory) {
    const rows = chart.reports.filter((report) => report.category === reportCategory[subtab]);
    return <>{bar(`${subtab} reports`, rows.length)}<RecordBrowser key={subtab} rows={rows} empty={`No ${subtab.toLowerCase()} on file`} columns={[
      { label: 'Date', render: (row) => formatShort(row.performedAt) },
      { label: subtab === 'Micro' ? 'Test' : subtab === 'Imaging' ? 'Exam' : 'Procedure', render: (row) => <><strong>{row.display}</strong><small>{row.performer}</small></> },
      { label: 'Impression', render: (row) => row.impression.split('\n')[0], className: 'cell-clamp' },
      { label: 'Status', render: (row) => <StatusTag status={row.status} /> },
    ]} detail={(row) => <ReportDetail report={row} practitioners={practitioners} />} /></>;
  }
  if (subtab === 'Meds') {
    const order = ['scheduled', 'continuous', 'prn', 'home'];
    const rows = [...chart.medications].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.display.localeCompare(b.display));
    return <>{bar('Inpatient and prior-to-admission medications', rows.length)}<RecordBrowser key={subtab} rows={rows} group={(row) => medicationKindLabel[row.kind]} columns={[
      { label: 'Medication', render: (row) => <><strong>{row.display}</strong><small>{sig(row)}</small></> },
      { label: 'Start', render: (row) => formatDay(row.startedAt) },
      { label: 'End', render: (row) => row.endedAt ? formatDay(row.endedAt) : '—' },
      { label: 'Status', render: (row) => <StatusTag status={row.status} /> },
    ]} detail={(row) => <MedDetail med={row} chart={chart} practitioners={practitioners} />} /></>;
  }
  if (subtab === 'Media' || subtab === 'Consents') {
    const rows = chart.documents.filter((item) => item.kind === (subtab === 'Media' ? 'media' : 'consent'));
    return <>{bar(subtab === 'Media' ? 'Scanned documents and images' : 'Consent forms and regulatory notices', rows.length)}<RecordBrowser key={subtab} rows={rows} columns={[
      { label: 'Date', render: (row) => formatDay(row.createdAt) },
      { label: 'Document', render: (row) => <><strong>{row.display}</strong><small>{row.type}</small></> },
      { label: subtab === 'Media' ? 'Status' : 'Signed by', render: (row) => subtab === 'Media' ? <StatusTag status={row.status} /> : row.signedBy ?? '—' },
      ...(subtab === 'Consents' ? [{ label: 'Status', render: (row: typeof rows[number]) => <StatusTag status={row.status} /> }] : []),
    ]} detail={(row) => <DetailPane title={row.display} subtitle={row.type} status={row.status} meta={[['Date', formatDateTime(row.createdAt)], ['Signed by', row.signedBy ?? '—'], ['Detail', row.detail]]}>
      {row.kind === 'media' && <div className="media-preview"><FileImage size={36} /><span>{row.type}</span><small>Preview not available in demo</small></div>}
    </DetailPane>} /></>;
  }
  if (subtab === 'Other Orders') {
    const rows = chart.orders.filter((item) => item.category !== 'Medications' && item.category !== 'IV Fluids & Infusions');
    return <>{bar('Non-medication orders', rows.length)}<RecordBrowser key={subtab} rows={rows} group={(row) => row.category} columns={[
      { label: 'Ordered', render: (row) => formatShort(row.orderedAt) },
      { label: 'Order', render: (row) => <><strong>{row.display}</strong><small>{row.detail}</small></>, className: 'cell-clamp' },
      { label: 'Status', render: (row) => <StatusTag status={row.status} label={orderStatusLabel[row.status]} /> },
    ]} detail={(row) => <OrderDetail order={row} practitioners={practitioners} />} /></>;
  }
  if (subtab === 'LDAs') {
    const now = chartNow(chart);
    return <>{bar('Lines, drains, airways and wounds', chart.ldas.length)}<RecordBrowser key={subtab} rows={chart.ldas} columns={[
      { label: 'Device', render: (row) => <><strong>{row.type}</strong><small>{row.site}</small></> },
      { label: 'Placed', render: (row) => formatShort(row.placedAt) },
      { label: 'Removed', render: (row) => row.removedAt ? formatShort(row.removedAt) : '—' },
      { label: 'Days', render: (row) => String(Math.max(1, Math.ceil(((row.removedAt ? new Date(row.removedAt).getTime() : now) - new Date(row.placedAt).getTime()) / 86_400_000))) },
    ]} detail={(row) => <DetailPane title={`${row.type} — ${row.site}`} subtitle={row.detail} status={row.removedAt ? 'removed' : 'active'} meta={[['Placed', formatDateTime(row.placedAt)], ['Removed', row.removedAt ? formatDateTime(row.removedAt) : '—']]}>
      <h4>Assessments</h4><ul className="detail-list">{[...row.assessments].reverse().map((item) => <li key={item.recordedAt}>{item.finding}<small>{formatShort(item.recordedAt)} · {name(item.performerId)}</small></li>)}</ul>
    </DetailPane>} /></>;
  }
  if (subtab === 'Episodes') {
    return <>{bar('Episodes of care', chart.episodes.length)}<RecordBrowser key={subtab} rows={chart.episodes} columns={[
      { label: 'Episode', render: (row) => <><strong>{row.display}</strong><small>{row.type}</small></> },
      { label: 'Start', render: (row) => formatDay(row.startedAt) },
      { label: 'Provider', render: (row) => name(row.providerId) },
      { label: 'Status', render: (row) => <StatusTag status={row.status} /> },
    ]} detail={(row) => <DetailPane title={row.display} subtitle={row.type} status={row.status} meta={[['Responsible provider', name(row.providerId)], ['Start', formatDay(row.startedAt)], ['End', row.endedAt ? formatDay(row.endedAt) : '—']]} />} /></>;
  }
  if (subtab === 'Bookmarks') {
    return <>{bar('Items bookmarked by the care team', chart.bookmarks.length)}<RecordBrowser key={subtab} rows={chart.bookmarks} empty="No bookmarks" columns={[
      { label: 'Date', render: (row) => formatDay(row.createdAt) },
      { label: 'Bookmark', render: (row) => <><strong>{row.label}</strong><small>{row.source}</small></> },
      { label: 'By', render: (row) => name(row.createdById) },
    ]} detail={(row) => <DetailPane title={row.label} subtitle={`From ${row.source}`} meta={[['Bookmarked by', name(row.createdById)], ['Date', formatDateTime(row.createdAt)], ['Note', row.note]]} />} /></>;
  }
  return null;
}
