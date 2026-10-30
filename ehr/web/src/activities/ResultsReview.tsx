import { useState } from 'react';
import type { Observation, PatientChart } from '@app/contracts';
import { SummaryBar } from '@app/ui';
import { encounterDays, flagOf, formatRange, formatValue, groupBy, labs, newestFirst, trendableLabs, vitals, type ViewProps } from '../chartData';
import { formatShort } from '../format';
import { RecordBrowser, ReportDetail, StatusTag, TimeGrid, timeColumn, type GridSection } from './shared';
import { TrendChart } from './TrendChart';

// Lab results as a grid: panels as sections, components as rows, collection times as columns (newest first)
export function LabGrid({ observations }: { observations: Observation[] }) {
  const sections: GridSection[] = groupBy(observations, (item) => item.panel).map(([panel, items]) => ({
    title: panel,
    rows: groupBy(items, (item) => item.code.code).map(([code, values]) => ({
      key: code, label: values[0].code.display, detail: `${formatRange(values[0])} ${values[0].unit}`,
      cells: Object.fromEntries(values.map((item) => [item.effectiveAt, { text: formatValue(item), flag: flagOf(item) }])),
    })),
  }));
  return <TimeGrid rowHeader="Component" columns={newestFirst(observations.map((item) => item.effectiveAt)).map(timeColumn)} sections={sections} />;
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

export function ResultsReview({ chart, practitioners, subtab }: ViewProps) {
  const bar = (detail: string) => <SummaryBar label={subtab}>{detail}</SummaryBar>;
  if (subtab === 'All Results' || subtab === 'Labs') {
    const others = subtab === 'All Results' ? chart.reports.filter((report) => report.category !== 'procedure' && report.category !== 'surgery') : [];
    return <>
      {bar(subtab === 'Labs' ? 'Laboratory results by collection time · H/L outside the reference range' : 'Laboratory results, then imaging, cardiology, microbiology and pathology reports')}
      <LabGrid observations={labs(chart).filter((item) => item.code.code !== 'poc-glucose')} />
      <h3 className="page-subheading">Point of care glucose</h3>
      <LabGrid observations={labs(chart).filter((item) => item.code.code === 'poc-glucose')} />
      {others.length > 0 && <><h3 className="page-subheading">Reports</h3><table className="flat-table"><thead><tr><th>DATE</th><th>RESULT</th><th>TYPE</th><th>IMPRESSION</th><th>STATUS</th></tr></thead><tbody>{others.map((report) => <tr key={report.id}>
        <td>{formatShort(report.performedAt)}</td><td><strong>{report.display}</strong></td><td>{report.category}</td><td className="cell-clamp">{report.impression.split('\n')[0]}</td><td><StatusTag status={report.status} /></td>
      </tr>)}</tbody></table></>}
    </>;
  }
  if (subtab === 'Imaging' || subtab === 'EKG') {
    const rows = chart.reports.filter((report) => subtab === 'Imaging' ? report.category === 'imaging' : report.display.startsWith('ECG'));
    return <>{bar(subtab === 'EKG' ? '12-lead ECGs with measured intervals' : 'Radiology reports')}<RecordBrowser key={subtab} rows={rows} empty={`No ${subtab === 'EKG' ? 'ECGs' : 'imaging'} on file`} columns={[
      { label: 'Date', render: (row) => formatShort(row.performedAt) },
      { label: subtab === 'EKG' ? 'Rhythm / rate' : 'Exam', render: (row) => subtab === 'EKG' ? <><strong>{row.measurements[0]?.value}</strong><small>{row.measurements[1]?.value}</small></> : <><strong>{row.display}</strong><small>{row.performer}</small></> },
      { label: 'Impression', render: (row) => row.impression.split('\n')[0], className: 'cell-clamp' },
      { label: 'Status', render: (row) => <StatusTag status={row.status} /> },
    ]} detail={(row) => <ReportDetail report={row} practitioners={practitioners} />} /></>;
  }
  if (subtab === 'Graph Components') return <>{bar('Trend any lab or vital sign · shaded band is the reference range · hover a point for its value')}<GraphComponents chart={chart} /></>;
  return null;
}
