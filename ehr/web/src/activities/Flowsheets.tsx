import { Metric, MetricRow, SummaryBar } from '@app/ui';
import { chartNow, flagOf, formatValue, groupBy, initialsOf, nameOf, newestFirst, shiftOf, vitals, withinHours, type ViewProps } from '../chartData';
import { formatDateTime, formatMonthDay, formatShort, formatTime } from '../format';
import { StatusTag, TimeGrid, timeColumn, type GridRow } from './shared';

const vitalRows: [string, string][] = [['temperature', 'Temp (°C)'], ['heart-rate', 'Heart rate (bpm)'], ['bp', 'BP (mmHg)'], ['resp-rate', 'Resp rate (/min)'], ['oxygen-sat', 'SpO2 (%)'], ['o2-flow', 'O2 (L/min)'], ['pain', 'Pain (0–10)'], ['weight', 'Weight (kg)']];

export function Flowsheets({ chart, practitioners, subtab }: ViewProps) {
  const now = chartNow(chart);
  if (subtab === 'Vitals') {
    const items = vitals(chart);
    const at = (code: string, stamp: string) => items.find((item) => item.code.code === code && item.effectiveAt === stamp);
    const rows: GridRow[] = vitalRows.map(([code, label]) => ({
      key: code, label,
      cells: Object.fromEntries(newestFirst(items.map((item) => item.effectiveAt)).flatMap((stamp) => {
        if (code === 'bp') {
          const systolic = at('systolic-bp', stamp);
          const diastolic = at('diastolic-bp', stamp);
          return systolic && diastolic ? [[stamp, { text: `${systolic.value}/${diastolic.value}`, flag: flagOf(systolic) || flagOf(diastolic), title: `Charted by ${nameOf(practitioners, systolic.performerId)}` }]] : [];
        }
        const item = at(code, stamp);
        return item ? [[stamp, { text: formatValue(item), flag: flagOf(item), title: `Charted by ${nameOf(practitioners, item.performerId)}` }]] : [];
      })),
    }));
    return <><SummaryBar label="Vitals">Every 4 hours · newest on the left · H/L outside the normal range</SummaryBar>
      <TimeGrid rowHeader="Vital sign" columns={newestFirst(items.map((item) => item.effectiveAt)).map(timeColumn)} sections={[{ title: '', rows }]} /></>;
  }
  if (subtab === 'I&O') {
    const shifts = groupBy([...chart.intakeOutput].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)), (item) => shiftOf(item.recordedAt).key);
    const columns = shifts.map(([key, items]) => ({ key, label: <><span>{formatMonthDay(`${shiftOf(items[0].recordedAt).day}T12:00:00`)}</span><strong>{shiftOf(items[0].recordedAt).label}</strong></> }));
    const sum = (items: typeof chart.intakeOutput) => items.reduce((total, item) => total + item.volumeMl, 0);
    const rowsFor = (direction: 'intake' | 'output'): GridRow[] => {
      const types = [...new Set(chart.intakeOutput.filter((item) => item.direction === direction).map((item) => item.type))];
      return [
        ...types.map((type) => ({ key: `${direction}-${type}`, label: type, cells: Object.fromEntries(shifts.map(([key, items]) => {
          const matches = items.filter((item) => item.direction === direction && item.type === type);
          return [key, matches.length ? { text: String(sum(matches)), title: matches.map((item) => `${formatShort(item.recordedAt)} ${item.volumeMl} mL`).join('\n') } : undefined];
        })) })),
        { key: `${direction}-total`, label: `Total ${direction}`, cells: Object.fromEntries(shifts.map(([key, items]) => [key, { text: String(sum(items.filter((item) => item.direction === direction))) }])) },
      ];
    };
    const net = Object.fromEntries(shifts.map(([key, items]) => {
      const value = sum(items.filter((item) => item.direction === 'intake')) - sum(items.filter((item) => item.direction === 'output'));
      return [key, { text: `${value > 0 ? '+' : ''}${value}` }];
    }));
    const last24 = chart.intakeOutput.filter((item) => withinHours(item.recordedAt, now, 24));
    const intake24 = sum(last24.filter((item) => item.direction === 'intake'));
    const output24 = sum(last24.filter((item) => item.direction === 'output'));
    const stayNet = sum(chart.intakeOutput.filter((item) => item.direction === 'intake')) - sum(chart.intakeOutput.filter((item) => item.direction === 'output'));
    return <><SummaryBar label="I&O">Volumes in mL by shift · hover a value for individual entries</SummaryBar>
      <MetricRow><Metric label="Intake, last 24 h" value={`${intake24} mL`} /><Metric label="Output, last 24 h" value={`${output24} mL`} /><Metric label="Net, last 24 h" value={`${intake24 - output24 > 0 ? '+' : ''}${intake24 - output24} mL`} /><Metric label="Net, this admission" value={`${stayNet > 0 ? '+' : ''}${stayNet} mL`} /></MetricRow>
      <TimeGrid rowHeader="Shift" columns={columns} sections={[{ title: 'Intake', rows: rowsFor('intake') }, { title: 'Output', rows: rowsFor('output') }, { title: 'Balance', rows: [{ key: 'net', label: 'Net', cells: net }] }]} /></>;
  }
  if (subtab === 'Assessments') {
    const times = newestFirst(chart.assessments.map((item) => item.recordedAt));
    const rows: GridRow[] = groupBy([...chart.assessments].reverse(), (item) => item.group).map(([group, items]) => ({
      key: group, label: group,
      cells: Object.fromEntries(items.map((item) => [item.recordedAt, { text: item.finding, abnormal: item.abnormal, title: `${item.abnormal ? 'Exception to WDL' : 'Within defined limits'} · ${nameOf(practitioners, item.performerId)}` }])),
    }));
    return <><SummaryBar label="Assessments">Shift head-to-toe assessments · highlighted cells are exceptions to WDL (within defined limits)</SummaryBar>
      <TimeGrid rowHeader="System" wrap columns={times.map((stamp) => ({ key: stamp, label: <><span>{formatMonthDay(stamp)}</span><strong>{formatTime(stamp)}</strong><small>{initialsOf(practitioners, chart.assessments.find((item) => item.recordedAt === stamp)!.performerId)}</small></> }))} sections={[{ title: '', rows }]} /></>;
  }
  if (subtab === 'LDAs') {
    return <><SummaryBar label="LDAs">{chart.ldas.filter((item) => !item.removedAt).length} active · {chart.ldas.filter((item) => item.removedAt).length} removed this admission</SummaryBar>
      <div className="lda-cards">{chart.ldas.map((lda) => {
        const end = lda.removedAt ? new Date(lda.removedAt).getTime() : now;
        return <section key={lda.id} className={lda.removedAt ? 'lda-card lda-removed' : 'lda-card'}>
          <header><div><strong>{lda.type}</strong><span>{lda.site}</span></div><StatusTag status={lda.removedAt ? 'removed' : 'active'} /></header>
          <dl className="detail-meta"><div><dt>Details</dt><dd>{lda.detail}</dd></div><div><dt>Placed</dt><dd>{formatDateTime(lda.placedAt)}</dd></div><div><dt>{lda.removedAt ? 'Removed' : 'Line days'}</dt><dd>{lda.removedAt ? formatDateTime(lda.removedAt) : `${Math.ceil((end - new Date(lda.placedAt).getTime()) / 86_400_000)} days`}</dd></div></dl>
          <table className="detail-table"><thead><tr><th>TIME</th><th>ASSESSMENT</th><th>BY</th></tr></thead><tbody>{[...lda.assessments].reverse().map((item) => <tr key={item.recordedAt}><td>{formatShort(item.recordedAt)}</td><td>{item.finding}</td><td title={nameOf(practitioners, item.performerId)}>{initialsOf(practitioners, item.performerId)}</td></tr>)}</tbody></table>
        </section>;
      })}</div></>;
  }
  return null;
}
