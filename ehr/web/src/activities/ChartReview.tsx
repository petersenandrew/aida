import { Bookmark, BookmarkPlus, ChevronDown, Filter, Forward, Info, ListChecks, ListX, NotebookPen, RefreshCw, Share2, Eraser, FileImage, FileText, Table2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Observation, PatientChart, Report } from '@app/contracts';
import { chartNow, flagOf, formatRange, formatValue, groupBy, labs, medicationKindLabel, nameOf, sig, type ViewProps } from '../chartData';
import { formatDateTime, formatDay, formatTime } from '../format';
import { DetailPane, EpicToolbar, MedDetail, NoteDetail, OrderDetail, ReportDetail, StatusTag, ToolButton, ToolCheck, orderStatusLabel } from './shared';

const DAY = 86_400_000;
const startOfDay = (ms: number) => { const date = new Date(ms); date.setHours(0, 0, 0, 0); return date.getTime(); };

// Epic groups Chart Review rows by how long ago they happened
function bucketOf(stamp: string | null, now: number) {
  if (!stamp) return 'Unknown Date';
  const days = Math.floor((startOfDay(now) - startOfDay(new Date(stamp).getTime())) / DAY);
  if (days < 0) return 'Upcoming';
  if (days === 0) return 'Today';
  if (days <= 30) return 'Recent';
  if (days < 365) { const months = Math.max(1, Math.floor(days / 30)); return `${months} Month${months === 1 ? '' : 's'} Ago`; }
  const years = Math.floor(days / 365);
  return `${years} Year${years === 1 ? '' : 's'} Ago`;
}
const bucketOrder = (bucket: string) => bucket === 'Upcoming' ? -1 : bucket === 'Today' ? 0 : bucket === 'Recent' ? 1 : bucket === 'Unknown Date' ? 99999 : bucket.includes('Month') ? 1 + parseInt(bucket) : 20 + parseInt(bucket) * 12;
export function relativeStamp(stamp: string | null, now: number) {
  if (!stamp) return '';
  const days = Math.floor((startOfDay(now) - startOfDay(new Date(stamp).getTime())) / DAY);
  if (days === 0) return `Today at ${formatTime(stamp)}`;
  if (days === 1) return `Yesterday at ${formatTime(stamp)}`;
  return formatDateTime(stamp);
}

type ListFilter<T> = { label: string; kind: 'hide' | 'show'; test: (row: T) => boolean; checked?: boolean };
type ListColumn<T> = { label: string; render: (row: T) => ReactNode; width?: number };

// Chart Review list: toolbar, filter checkboxes, rows grouped by age, preview of the selected row
function ChartReviewList<T extends { id: string }>({ chart, rows, date, columns, filters = [], detail, empty = 'No records found.' }: {
  chart: PatientChart;
  rows: T[];
  date: (row: T) => string | null;
  columns: ListColumn<T>[];
  filters?: ListFilter<T>[];
  detail?: (row: T) => ReactNode;
  empty?: string;
}) {
  const now = chartNow(chart);
  const [checked, setChecked] = useState<string[]>(() => filters.filter((item) => item.checked).map((item) => item.label));
  const [filtersOn, setFiltersOn] = useState(true);
  const [preview, setPreview] = useState(Boolean(detail));
  const [selected, setSelected] = useState<string[]>([]);
  const [flagged, setFlagged] = useState<string[]>([]);
  const active = filtersOn ? filters.filter((item) => checked.includes(item.label)) : [];
  const shows = active.filter((item) => item.kind === 'show');
  const visible = rows
    .filter((row) => !active.some((item) => item.kind === 'hide' && item.test(row)))
    .filter((row) => shows.length === 0 || shows.some((item) => item.test(row)))
    .sort((a, b) => (date(b) ?? '').localeCompare(date(a) ?? ''));
  const groups = groupBy(visible, (row) => bucketOf(date(row), now)).sort(([a], [b]) => bucketOrder(a) - bucketOrder(b));
  const current = visible.find((row) => row.id === selected[0]) ?? visible[0];
  const toggleFilter = (label: string) => setChecked((items) => items.includes(label) ? items.filter((item) => item !== label) : [...items, label]);
  return <div className="chart-review">
    <EpicToolbar>
      {detail && <ToolCheck label="Preview" checked={preview} onChange={setPreview} />}{detail && <ChevronDown size={12} className="tool-caret" />}
      <span className="tool-divider" />
      <ToolButton icon={<RefreshCw size={14} className="icon-ok" />} label={`Refresh (${formatTime(new Date().toISOString())})`} />
      <span className="tool-divider" />
      <ToolButton icon={<ListChecks size={14} />} label="Select All" onClick={() => setSelected(visible.map((row) => row.id))} />
      <ToolButton icon={<ListX size={14} />} label="Deselect All" onClick={() => setSelected([])} />
      <span className="tool-divider" />
      <ToolButton icon={<NotebookPen size={14} />} label="Review Selected" disabled={selected.length === 0} />
      <span className="tool-divider" />
      <ToolButton icon={<Forward size={14} />} label="Route" />
      <span className="tool-divider" />
      <ToolButton icon={<BookmarkPlus size={14} />} label="Add to Bookmarks" disabled={selected.length === 0} onClick={() => setFlagged((items) => [...new Set([...items, ...selected])])} />
      <span className="tool-divider" />
      <ToolButton icon={<Share2 size={14} />} label="Patient Sharing" />
    </EpicToolbar>
    {filters.length > 0 && <EpicToolbar className="filter-row">
      <ToolButton icon={<Info size={14} />} label="Filters" />
      {filters.map((item) => <ToolCheck key={item.label} label={item.label} checked={checked.includes(item.label)} onChange={() => toggleFilter(item.label)} />)}
      <span className="toolbar-spacer" />
      <ToolButton icon={<Eraser size={14} />} label="Clear Filters" onClick={() => setChecked([])} />
      <button className={filtersOn ? 'toggle-switch toggle-on' : 'toggle-switch'} onClick={() => setFiltersOn(!filtersOn)} aria-pressed={filtersOn}>{filtersOn ? 'On' : 'Off'}</button>
    </EpicToolbar>}
    <div className={preview && detail ? 'chart-review-body with-preview' : 'chart-review-body'}>
      <div className="chart-review-list">
        <table>
          <thead><tr><th className="flag-col" />{columns.map((column) => <th key={column.label} style={column.width ? { width: column.width } : undefined}>{column.label}</th>)}</tr></thead>
          {visible.length === 0 ? <tbody><tr><td colSpan={columns.length + 1} className="muted-text cr-empty">{empty}</td></tr></tbody> : groups.map(([bucket, items]) => <tbody key={bucket}>
            <tr className="cr-group"><th colSpan={columns.length + 1}><span>{bucket}</span></th></tr>
            {items.map((row) => <tr key={row.id} className={selected.includes(row.id) || (selected.length === 0 && row === current && preview) ? 'cr-selected' : undefined} tabIndex={0}
              onClick={(event) => setSelected(event.ctrlKey ? [...selected, row.id] : [row.id])} onKeyDown={(event) => { if (event.key === 'Enter') setSelected([row.id]); }}>
              <td className="flag-col"><button className={flagged.includes(row.id) ? 'bookmark-flag flagged' : 'bookmark-flag'} onClick={(event) => { event.stopPropagation(); setFlagged((items) => items.includes(row.id) ? items.filter((item) => item !== row.id) : [...items, row.id]); }} aria-label="Bookmark"><Bookmark size={14} /></button></td>
              {columns.map((column) => <td key={column.label}>{column.render(row)}</td>)}
            </tr>)}
          </tbody>)}
        </table>
      </div>
      {preview && detail && current && <aside className="chart-review-preview">{detail(current)}</aside>}
    </div>
  </div>;
}

type LabRow = { id: string; at: string; name: string; status: string; kind: 'lab' | 'micro' | 'path'; agency: string; orderClass: string; items?: Observation[]; report?: Report; by: string };

function labRows(chart: PatientChart): LabRow[] {
  const panels: LabRow[] = groupBy(labs(chart), (item) => `${item.panel}|${item.effectiveAt}`).map(([key, items]) => ({
    id: key, at: items[0].effectiveAt, name: items[0].panel.toUpperCase(), items, kind: 'lab', by: items[0].performerId,
    status: 'Completed - Final result', agency: items[0].code.code === 'poc-glucose' ? '' : 'HOSPITAL LAB', orderClass: items[0].code.code === 'poc-glucose' ? 'Point Of Care' : 'Unit Collect',
  }));
  const reports: LabRow[] = chart.reports.filter((report) => report.category === 'pathology' || report.category === 'microbiology').map((report) => ({
    id: report.id, at: report.performedAt, name: report.display.toUpperCase(), report, kind: report.category === 'pathology' ? 'path' : 'micro', by: report.orderedById,
    status: report.status === 'final' ? 'Completed - Final result' : report.status === 'preliminary' ? 'Preliminary result' : 'Active - Needs to be Collected', agency: report.performer, orderClass: 'Lab Collect',
  }));
  return [...panels, ...reports];
}

const imagingModality = (report: Report) => /^XR/i.test(report.display) ? 'XR' : /^CT/i.test(report.display) ? 'CT' : /^MR/i.test(report.display) ? 'MRI' : /^US|ultrasound/i.test(report.display) ? 'US' : /mammo/i.test(report.display) ? 'Mammo' : '';
const imagingFilters = ['XR', 'Mammo', 'IR', 'FL', 'CT', 'US', 'MRI', 'NM', 'Echo', 'Cath'];

export function ChartReview({ chart, practitioners, subtab }: ViewProps) {
  const now = chartNow(chart);
  const name = (id: string | null) => nameOf(practitioners, id);
  const when = (stamp: string | null) => relativeStamp(stamp, now);
  const encounterType = chart.encounter?.type ?? 'Hospital Encounter';

  if (subtab === 'Encounters') return <ChartReviewList key={subtab} chart={chart} rows={chart.encounters} date={(row) => row.startedAt}
    filters={[{ label: 'Hide Canceled', kind: 'hide', test: () => false, checked: true }, { label: 'Hospital', kind: 'show', test: (row) => /inpatient|hospital|emergency/i.test(row.type) }, { label: 'Office Visit', kind: 'show', test: (row) => /office|clinic|outpatient/i.test(row.type) }, { label: 'Telephone', kind: 'show', test: (row) => /phone/i.test(row.type) }]}
    columns={[{ label: 'Date', render: (row) => formatDay(row.startedAt) }, { label: 'Type', render: (row) => row.type }, { label: 'Department', render: (row) => row.department }, { label: 'Provider', render: (row) => name(row.providerId) }, { label: 'Description', render: (row) => row.reason }]}
    detail={(row) => <DetailPane title={`${row.type} — ${row.department}`} subtitle={row.reason} status={row.status} meta={[['Provider', name(row.providerId)], ['Location', row.room], ['Start', formatDateTime(row.startedAt)], ['End', row.endedAt ? formatDateTime(row.endedAt) : '—']]} />} />;

  if (subtab === 'Notes') return <ChartReviewList key={subtab} chart={chart} rows={chart.notes} date={(row) => row.createdAt}
    filters={[{ label: 'Exclude', kind: 'hide', test: () => false, checked: true }, { label: 'Me', kind: 'show', test: (row) => row.authorId === 'nurse-a' }, { label: 'Provider Only', kind: 'show', test: (row) => row.authorId.startsWith('dr-') }, { label: 'Nursing', kind: 'show', test: (row) => /nurs|handoff/i.test(row.type) }, { label: 'Consult', kind: 'show', test: (row) => /consult/i.test(row.type) }, { label: 'HP', kind: 'show', test: (row) => row.type === 'H&P' }, { label: 'DC Summary', kind: 'show', test: (row) => /discharge/i.test(row.type) }]}
    columns={[{ label: 'Date of Service', render: (row) => when(row.createdAt) }, { label: 'Summary', render: () => <FileText size={14} className="muted-icon" /> }, { label: 'Type', render: (row) => row.type }, { label: 'Author', render: (row) => name(row.authorId) }]}
    detail={(row) => <NoteDetail note={row} practitioners={practitioners} />} />;

  if (subtab === 'Labs') return <ChartReviewList key={subtab} chart={chart} rows={labRows(chart)} date={(row) => row.at}
    filters={[{ label: 'Hide Canceled', kind: 'hide', test: () => false, checked: true }, { label: 'w/Results', kind: 'hide', test: (row) => row.status.startsWith('Active') }, { label: 'Path', kind: 'show', test: (row) => row.kind === 'path' }, { label: 'Micro', kind: 'show', test: (row) => row.kind === 'micro' }, { label: 'Labs', kind: 'show', test: (row) => row.kind === 'lab', checked: true }]}
    columns={[{ label: 'Date/Time', render: (row) => when(row.at) }, { label: 'Test', render: (row) => row.name }, { label: 'Status', render: (row) => row.status }, { label: 'Authorizing Provid', render: (row) => name(row.by) }, { label: 'Encounter Type', render: () => encounterType }, { label: 'Order Class', render: (row) => row.orderClass }, { label: 'Resulting Agency', render: (row) => row.agency }]}
    detail={(row) => row.report ? <ReportDetail report={row.report} practitioners={practitioners} /> : <DetailPane title={row.name} status="final" meta={[['Collected', formatDateTime(row.at)], ['Collected by', name(row.by)]]}>
      <table className="detail-table"><thead><tr><th>COMPONENT</th><th>VALUE</th><th>REFERENCE</th></tr></thead><tbody>{row.items!.map((item) => <tr key={item.id} className={flagOf(item) ? 'cell-abnormal' : undefined}><th>{item.code.display}</th><td>{formatValue(item)} {item.unit}{flagOf(item) && <b className="cell-flag">{flagOf(item)}</b>}</td><td>{formatRange(item)}</td></tr>)}</tbody></table>
    </DetailPane>} />;

  if (subtab === 'Imaging') return <ChartReviewList key={subtab} chart={chart} rows={chart.reports.filter((report) => report.category === 'imaging')} date={(row) => row.performedAt}
    filters={[{ label: 'Hide Canceled', kind: 'hide', test: () => false, checked: true }, { label: 'Active Orders', kind: 'hide', test: () => false, checked: true }, { label: 'w/Results', kind: 'hide', test: (row) => row.status === 'pending' }, ...imagingFilters.map((label) => ({ label, kind: 'show' as const, test: (row: Report) => imagingModality(row) === label }))]}
    columns={[{ label: 'Ordered', render: (row) => when(row.performedAt) }, { label: 'Service Date', render: (row) => formatDay(row.performedAt) }, { label: 'Accession #', render: (row) => row.id.replace(/\D/g, '').padStart(7, '3') }, { label: 'Exam', render: (row) => row.display.toUpperCase() }, { label: 'Status', render: (row) => row.status === 'final' ? 'Final result' : row.status === 'preliminary' ? 'Preliminary' : 'Ordered' }]}
    detail={(row) => <ImagingPreview report={row} practitioners={practitioners} />} />;

  if (subtab === 'Procedures') return <ChartReviewList key={subtab} chart={chart} rows={chart.reports.filter((report) => report.category === 'procedure' || report.category === 'surgery')} date={(row) => row.performedAt}
    filters={[{ label: 'Hide Canceled', kind: 'hide', test: () => false, checked: true }, { label: 'Surgical', kind: 'show', test: (row) => row.category === 'surgery' }, { label: 'Bedside', kind: 'show', test: (row) => row.category === 'procedure' }]}
    columns={[{ label: 'Date', render: (row) => when(row.performedAt) }, { label: 'Procedure', render: (row) => row.display }, { label: 'Status', render: (row) => <StatusTag status={row.status} /> }, { label: 'Provider', render: (row) => row.performer }]}
    detail={(row) => <ReportDetail report={row} practitioners={practitioners} />} />;

  if (subtab === 'LDAs') return <ChartReviewList key={subtab} chart={chart} rows={chart.ldas} date={(row) => row.placedAt}
    filters={[{ label: 'Active Only', kind: 'hide', test: (row) => Boolean(row.removedAt) }, { label: 'Lines', kind: 'show', test: (row) => /line|iv|catheter/i.test(row.type) }, { label: 'Drains', kind: 'show', test: (row) => /drain|foley|tube/i.test(row.type) }, { label: 'Wounds', kind: 'show', test: (row) => /wound|incision/i.test(row.type) }]}
    columns={[{ label: 'Placed', render: (row) => when(row.placedAt) }, { label: 'Type', render: (row) => row.type }, { label: 'Site', render: (row) => row.site }, { label: 'Removed', render: (row) => row.removedAt ? formatDateTime(row.removedAt) : '' }, { label: 'Days', render: (row) => String(Math.max(1, Math.ceil(((row.removedAt ? new Date(row.removedAt).getTime() : now) - new Date(row.placedAt).getTime()) / DAY))) }]}
    detail={(row) => <DetailPane title={`${row.type} — ${row.site}`} subtitle={row.detail} status={row.removedAt ? 'removed' : 'active'} meta={[['Placed', formatDateTime(row.placedAt)], ['Removed', row.removedAt ? formatDateTime(row.removedAt) : '—']]}>
      <h4>Assessments</h4><ul className="detail-list">{[...row.assessments].reverse().map((item) => <li key={item.recordedAt}>{item.finding}<small>{formatDateTime(item.recordedAt)} · {name(item.performerId)}</small></li>)}</ul>
    </DetailPane>} />;

  if (subtab === 'ECG') return <ChartReviewList key={subtab} chart={chart} rows={chart.reports.filter((report) => report.category === 'cardiology')} date={(row) => row.performedAt}
    filters={[{ label: 'Hide Canceled', kind: 'hide', test: () => false, checked: true }, { label: 'ECG', kind: 'show', test: (row) => /ecg|ekg/i.test(row.display) }, { label: 'Echo', kind: 'show', test: (row) => /echo/i.test(row.display) }]}
    columns={[{ label: 'Date', render: (row) => when(row.performedAt) }, { label: 'Test', render: (row) => row.display.toUpperCase() }, { label: 'Status', render: (row) => row.status === 'final' ? 'Final result' : row.status }, { label: 'Ordering Provider', render: (row) => name(row.orderedById) }]}
    detail={(row) => <ReportDetail report={row} practitioners={practitioners} />} />;

  if (subtab === 'Other Orders') return <ChartReviewList key={subtab} chart={chart} rows={chart.orders.filter((order) => !['Medications', 'IV Fluids & Infusions', 'Labs', 'Imaging'].includes(order.category))} date={(row) => row.orderedAt}
    filters={[{ label: 'Hide Canceled', kind: 'hide', test: (row) => row.status === 'discontinued', checked: true }, { label: 'Active Orders', kind: 'hide', test: (row) => row.status !== 'active' }, { label: 'Nursing', kind: 'show', test: (row) => row.category === 'Nursing' }, { label: 'Consults', kind: 'show', test: (row) => row.category === 'Consults' }, { label: 'Diet', kind: 'show', test: (row) => row.category === 'Diet' }]}
    columns={[{ label: 'Ordered', render: (row) => when(row.orderedAt) }, { label: 'Order', render: (row) => row.display }, { label: 'Order Type', render: (row) => row.category }, { label: 'Status', render: (row) => orderStatusLabel[row.status] }, { label: 'Ordering Provider', render: (row) => name(row.orderedById) }]}
    detail={(row) => <OrderDetail order={row} practitioners={practitioners} />} />;

  if (subtab === 'Meds') return <ChartReviewList key={subtab} chart={chart} rows={chart.medications} date={(row) => row.startedAt}
    filters={[{ label: 'Hide Canceled', kind: 'hide', test: () => false, checked: true }, { label: 'Active', kind: 'hide', test: (row) => row.status !== 'active' }, { label: 'Inpatient', kind: 'show', test: (row) => row.kind !== 'home' }, { label: 'Outpatient', kind: 'show', test: (row) => row.kind === 'home' }]}
    columns={[{ label: 'Start', render: (row) => when(row.startedAt) }, { label: 'Medication', render: (row) => <><strong>{row.display}</strong><small>{sig(row)}</small></> }, { label: 'Class', render: (row) => medicationKindLabel[row.kind] }, { label: 'End', render: (row) => row.endedAt ? formatDay(row.endedAt) : '' }, { label: 'Status', render: (row) => <StatusTag status={row.status} /> }]}
    detail={(row) => <MedDetail med={row} chart={chart} practitioners={practitioners} />} />;

  if (subtab === 'Episodes') return <ChartReviewList key={subtab} chart={chart} rows={chart.episodes} date={(row) => row.startedAt}
    filters={[{ label: 'Active Only', kind: 'hide', test: (row) => row.status !== 'active' }]}
    columns={[{ label: 'Start', render: (row) => formatDay(row.startedAt) }, { label: 'Episode', render: (row) => row.display }, { label: 'Type', render: (row) => row.type }, { label: 'Provider', render: (row) => name(row.providerId) }, { label: 'Status', render: (row) => <StatusTag status={row.status} /> }]}
    detail={(row) => <DetailPane title={row.display} subtitle={row.type} status={row.status} meta={[['Responsible provider', name(row.providerId)], ['Start', formatDay(row.startedAt)], ['End', row.endedAt ? formatDay(row.endedAt) : '—']]} />} />;

  if (subtab === 'Misc Reports' || subtab === 'Media') {
    const rows = chart.documents.filter((item) => item.kind === (subtab === 'Media' ? 'media' : 'consent'));
    return <ChartReviewList key={subtab} chart={chart} rows={rows} date={(row) => row.createdAt}
      filters={subtab === 'Media' ? [{ label: 'Scanned', kind: 'show', test: (row) => row.status === 'scanned' }, { label: 'Images', kind: 'show', test: (row) => /image/i.test(row.type) }] : [{ label: 'Consents', kind: 'show', test: (row) => /consent/i.test(row.type) }, { label: 'Forms', kind: 'show', test: (row) => !/consent/i.test(row.type) }]}
      columns={[{ label: 'Date', render: (row) => when(row.createdAt) }, { label: subtab === 'Media' ? 'Document Type' : 'Report', render: (row) => row.display }, { label: 'Description', render: (row) => row.type }, { label: 'Status', render: (row) => row.status }]}
      detail={(row) => <DetailPane title={row.display} subtitle={row.type} status={row.status} meta={[['Date', formatDateTime(row.createdAt)], ['Signed by', row.signedBy ?? '—'], ['Detail', row.detail]]}>{row.kind === 'media' && <div className="media-preview"><FileImage size={36} /><span>{row.type}</span><small>Preview not available</small></div>}</DetailPane>} />;
  }

  if (subtab === 'Referrals') return <ChartReviewList key={subtab} chart={chart} rows={chart.orders.filter((order) => order.category === 'Referrals')} date={(row) => row.orderedAt}
    filters={[{ label: 'Open', kind: 'hide', test: (row) => row.status !== 'active' && row.status !== 'pended' }, { label: 'Home Health', kind: 'show', test: (row) => /home/i.test(row.display) }, { label: 'Follow-up', kind: 'show', test: (row) => /follow-up/i.test(row.display) }]}
    columns={[{ label: 'Date', render: (row) => when(row.orderedAt) }, { label: 'Referral', render: (row) => row.display }, { label: 'Referred By', render: (row) => name(row.orderedById) }, { label: 'Status', render: (row) => row.detail }]}
    detail={(row) => <OrderDetail order={row} practitioners={practitioners} />} />;

  // Letters have no records yet; the columns match Epic's list
  const emptyColumns: Record<string, string[]> = { Letters: ['Date', 'Letter', 'From', 'To', 'Status'] };
  return <ChartReviewList<{ id: string }> key={subtab} chart={chart} rows={[]} date={() => null} empty="No records found." columns={(emptyColumns[subtab] ?? ['Date', 'Description']).map((label) => ({ label, render: () => '' }))} />;
}

// Imaging preview: PACS link, result information, impression, narrative
function ImagingPreview({ report, practitioners }: { report: Report; practitioners: Map<string, string> }) {
  return <article className="imaging-preview">
    <h4 className="preview-head">PACS Images</h4><button className="epic-link"><Table2 size={11} /> Show images for {report.display.toUpperCase()}</button>
    <h4 className="preview-head">External Result Report</h4><button className="epic-link">External Result Report</button>
    <h2 className="preview-title">Results <small>{report.display.toUpperCase()}</small></h2>
    <h4 className="preview-head">Result Information</h4>
    <dl className="epic-fields"><div><dt>Result Status</dt><dd>{report.status === 'final' ? 'Final result' : report.status}</dd></div><div><dt>Signing Physician</dt><dd>{report.performer}</dd></div><div><dt>Final Date Time</dt><dd>{formatDateTime(report.performedAt)}</dd></div><div><dt>Ordering</dt><dd>{nameOf(practitioners, report.orderedById)}</dd></div></dl>
    <h4 className="preview-head">Result Impression</h4><p className="report-text">{report.impression}</p>
    <h4 className="preview-head">Result Narrative</h4><p className="report-text">{report.findings}</p>
    <h4 className="preview-head">Patient Result Comments</h4><button className="epic-link"><Filter size={11} /> Release</button>
  </article>;
}
