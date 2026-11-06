import { ChevronDown, ChevronRight, ChevronsLeft, ChevronsUp, CircleHelp, Filter, History, LineChart, List, RefreshCw, Search, Wrench } from 'lucide-react';
import { useState } from 'react';
import type { Observation, PatientChart, Report } from '@app/contracts';
import { chartNow, encounterDays, flagOf, formatValue, groupBy, labs, trendableLabs, vitals, type ViewProps } from '../chartData';
import { formatDay, formatMonthDay, formatShort, formatTime } from '../format';
import { RecordBrowser, ReportDetail, StatusTag, TimeGrid, oldestFirst, type GridSection } from './shared';
import { TrendChart } from './TrendChart';

// Where each lab panel sits in the result tree on the right
const specimenOf = (panel: string) => /point of care|poc|istat/i.test(panel) ? 'POINT OF CARE' : /urin/i.test(panel) ? 'URINE' : 'BLOOD';
const reportGroup: Record<Report['category'], string> = { imaging: 'IMAGING', cardiology: 'CARDIOLOGY', microbiology: 'MICROBIOLOGY', pathology: 'PATHOLOGY', procedure: 'PROCEDURES', surgery: 'PROCEDURES' };

// Lab flowsheet: time runs left to right, component names on the right, H/L arrows on abnormal values
export function LabGrid({ observations }: { observations: Observation[] }) {
  const sections: GridSection[] = groupBy(observations, (item) => item.panel).map(([panel, items]) => ({
    title: panel.toUpperCase(),
    rows: groupBy(items, (item) => item.code.code).map(([code, values]) => ({
      key: code, label: values[0].code.display,
      cells: Object.fromEntries(values.map((item) => [item.effectiveAt, { text: formatValue(item), flag: flagOf(item) === 'H' ? '▲' : flagOf(item) === 'L' ? '▼' : '', title: `${item.referenceRange.low}–${item.referenceRange.high} ${item.unit}` }])),
    })),
  }));
  const stamps = oldestFirst(observations.map((item) => item.effectiveAt));
  // A year marker over the first column of each year, as Epic does
  const columns = stamps.map((stamp, index) => ({ key: stamp, label: <>{(index === 0 || stamps[index - 1].slice(0, 4) !== stamp.slice(0, 4)) && <b className="year-mark">{stamp.slice(0, 4)}</b>}<span>{formatDay(stamp).slice(0, 5)}/{stamp.slice(2, 4)}</span><strong>{formatTime(stamp)}</strong></> }));
  return <TimeGrid labelsRight rowHeader="" columns={columns} sections={sections} />;
}

function ResultTree({ chart, hidden, onToggle }: { chart: PatientChart; hidden: string[]; onToggle: (group: string) => void }) {
  const labGroups = [...new Set(labs(chart).map((item) => specimenOf(item.panel)))].sort();
  const otherGroups = [...new Set(chart.reports.map((report) => reportGroup[report.category]))].sort();
  const node = (group: string) => <li key={group}><ChevronRight size={12} /><span>{group}</span><input type="checkbox" checked={!hidden.includes(group)} onChange={() => onToggle(group)} aria-label={`Show ${group}`} /></li>;
  return <aside className="result-tree">
    <h3><List size={14} /> Lab Reports</h3>
    <div className="result-tree-search"><input placeholder="Search" aria-label="Search results" /><Search size={13} /><button className="icon-button tree-filter" aria-label="Filter"><Filter size={13} /></button></div>
    <ul>
      <li className="tree-root"><ChevronDown size={12} /><span>LABORATORY RESULTS</span></li>
      <ul>{labGroups.map(node)}</ul>
      <li className="tree-root"><ChevronDown size={12} /><span>RADIOLOGY/IMAGING/CARDIOLOGY</span></li>
      <ul>{otherGroups.map(node)}</ul>
    </ul>
  </aside>;
}

function ReportList({ chart, practitioners, category, empty }: { chart: PatientChart; practitioners: Map<string, string>; category: Report['category'][]; empty: string }) {
  const rows = chart.reports.filter((report) => category.includes(report.category)).sort((a, b) => b.performedAt.localeCompare(a.performedAt));
  return <RecordBrowser rows={rows} empty={empty} columns={[
    { label: 'Date', render: (row) => formatShort(row.performedAt) },
    { label: 'Result', render: (row) => <><strong>{row.display}</strong><small>{row.performer}</small></> },
    { label: 'Impression', render: (row) => row.impression.split('\n')[0], className: 'cell-clamp' },
    { label: 'Status', render: (row) => <StatusTag status={row.status} /> },
  ]} detail={(row) => <ReportDetail report={row} practitioners={practitioners} />} />;
}

// Components with more than one value can be graphed, over this admission or everything on file
function GraphComponents({ chart }: { chart: PatientChart }) {
  const [range, setRange] = useState<'admission' | 'all'>('admission');
  const [selected, setSelected] = useState<string[]>(() => trendableLabs(chart.observations, 4).map(([code]) => code));
  const admitted = encounterDays(chart)[0];
  const series = [...groupBy(labs(chart), (item) => item.code.code), ...groupBy(vitals(chart), (item) => item.code.code)]
    .map(([code, items]) => [code, items.filter((item) => range === 'all' || item.effectiveAt >= admitted)] as [string, Observation[]])
    .filter(([, items]) => items.length > 1);
  const toggle = (code: string) => setSelected((current) => current.includes(code) ? current.filter((item) => item !== code) : [...current, code]);
  return <>
    <div className="filter-chips" role="group" aria-label="Time range">{([['admission', 'This admission'], ['all', 'All results']] as const).map(([value, label]) => <button key={value} className={range === value ? 'chip-selected' : undefined} aria-pressed={range === value} onClick={() => setRange(value)}>{label}</button>)}</div>
    <div className="graph-layout">
      <nav className="graph-picker" aria-label="Components to graph">
        {groupBy(series, ([, items]) => items[0].category === 'laboratory' ? 'Labs' : 'Vital signs').map(([group, items]) => <fieldset key={group}><legend>{group}</legend>
          {items.map(([code, values]) => <label key={code}><input type="checkbox" checked={selected.includes(code)} onChange={() => toggle(code)} />{values[0].code.display}{values.some((item) => flagOf(item)) && <b className="cell-flag">!</b>}</label>)}
        </fieldset>)}
      </nav>
      <div className="graph-grid">{selected.length === 0 ? <p className="muted-text">Select components to graph.</p> : series.filter(([code]) => selected.includes(code)).map(([code, items]) => <TrendChart key={code} series={items} />)}</div>
    </div>
  </>;
}

// Results: Epic's results flowsheet with the report tree, plus report lists and graphs
export function Results({ chart, practitioners, subtab }: ViewProps) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [treeOpen, setTreeOpen] = useState(true);
  const toggle = (group: string) => setHidden((items) => items.includes(group) ? items.filter((item) => item !== group) : [...items, group]);
  if (subtab === 'Graph') return <GraphComponents chart={chart} />;
  if (subtab === 'Micro') return <ReportList chart={chart} practitioners={practitioners} category={['microbiology']} empty="No microbiology results" />;
  if (subtab === 'Imaging') return <ReportList chart={chart} practitioners={practitioners} category={['imaging']} empty="No imaging results" />;
  if (subtab === 'Cardiology') return <ReportList chart={chart} practitioners={practitioners} category={['cardiology']} empty="No cardiology results" />;
  if (subtab === 'Pathology') return <ReportList chart={chart} practitioners={practitioners} category={['pathology']} empty="No pathology results" />;

  const observations = labs(chart).filter((item) => !hidden.includes(specimenOf(item.panel)));
  const reports = subtab === 'All Results' ? chart.reports.filter((report) => !hidden.includes(reportGroup[report.category])) : [];
  const first = observations.length ? oldestFirst(observations.map((item) => item.effectiveAt))[0] : null;
  const span = first ? Math.round((chartNow(chart) - new Date(first).getTime()) / 86_400_000) : 0;
  return <div className={treeOpen ? 'results-layout' : 'results-layout tree-closed'}>
    <div className="results-main">
      <div className="results-head">
        <label className="tool-check"><input type="checkbox" />All Rows</label>
        <span className="toolbar-spacer" />
        <button className="icon-button" aria-label="Refresh"><RefreshCw size={14} className="icon-ok" /></button><span className="muted-text">just now</span>
        <button className="icon-button" aria-label="Time mark"><History size={14} /></button><span className="muted-text">Time Mark</span>
        <button className="icon-button" aria-label="Graph"><LineChart size={14} /></button>
        <button className="icon-button" aria-label="Help"><CircleHelp size={14} /></button>
        <button className="icon-button" aria-label="Settings"><Wrench size={14} /></button>
        <button className="icon-button" onClick={() => setTreeOpen(!treeOpen)} aria-label={treeOpen ? 'Hide report tree' : 'Show report tree'}><ChevronsLeft size={14} /></button>
      </div>
      {observations.length === 0 ? <p className="muted-text cr-empty">No lab results.</p> : <LabGrid observations={observations} />}
      {reports.length > 0 && <table className="flat-table results-reports"><thead><tr><th>DATE</th><th>RESULT</th><th>TYPE</th><th>IMPRESSION</th><th>STATUS</th></tr></thead><tbody>{reports.map((report) => <tr key={report.id}>
        <td>{formatMonthDay(report.performedAt)} {formatTime(report.performedAt)}</td><td><strong>{report.display}</strong></td><td>{reportGroup[report.category]}</td><td className="cell-clamp">{report.impression.split('\n')[0]}</td><td><StatusTag status={report.status} /></td>
      </tr>)}</tbody></table>}
      <p className="viewing-bar">Viewing: ~{span > 365 ? `${Math.round(span / 365)} yr` : `${span} d`} <span>Time Filter: <button className="epic-link">All Results <ChevronsUp size={11} /></button></span></p>
    </div>
    {treeOpen && <ResultTree chart={chart} hidden={hidden} onToggle={toggle} />}
  </div>;
}
