import { BarChart3, ChevronDown, ChevronLeft, ChevronRight, Layers, Plus, Table2, TableProperties, Wrench } from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';
import type { IntakeOutput as IoEntry, PatientChart } from '@app/contracts';
import { chartNow, localStamp, shiftOf, vitals, type ViewProps } from '../chartData';
import { formatMonthDay, formatTime } from '../format';
import { EpicToolbar, TimeGrid, ToolButton, ToolCheck, type GridRow } from './shared';

export type IoMode = 'Table' | 'Graph' | 'Cumulative' | 'I/O Flowsheet';
type Direction = IoEntry['direction'];

const addDays = (day: string, count: number) => {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + count);
  return localStamp(date.getTime()).slice(0, 10);
};
const sum = (items: IoEntry[]) => items.reduce((total, item) => total + item.volumeMl, 0);
const signed = (value: number) => `${value > 0 ? '+' : ''}${value.toLocaleString()}`;
const shiftKeys = (day: string) => [`${day}-D`, `${day}-N`];
const shiftLabel = { D: '0700 - 1859', N: '1900 - 0659' } as const;
const dayLabel = (day: string) => {
  const fmt = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${fmt(day)} - ${fmt(addDays(day, 1))}`;
};

// Epic's I/O report: In, Out and Net by shift for two days, with graph, cumulative and hourly flowsheet views.
// With onMode the view buttons are shown (Summary report); the Intake/Output activity uses sub-tabs instead.
export function IoReport({ chart, mode, onMode }: { chart: PatientChart; mode: IoMode; onMode?: (mode: IoMode) => void }) {
  const now = chartNow(chart);
  const [day, setDay] = useState(shiftOf(localStamp(now)).day);
  const [expanded, setExpanded] = useState(false);
  const [running, setRunning] = useState(false);
  const entries = chart.intakeOutput;
  const weightKg = vitals(chart).find((item) => item.code.code === 'weight')?.value;
  const days = [addDays(day, -1), day];
  const inShift = (key: string) => entries.filter((item) => shiftOf(item.recordedAt).key === key);
  const types = (direction: Direction) => [...new Set(entries.filter((item) => item.direction === direction).map((item) => item.type))];
  const perKg = (value: number) => weightKg ? `(${(value / weightKg).toFixed(2)})` : '';
  const admitted = (key: string) => entries.filter((item) => shiftOf(item.recordedAt).key <= key);
  const columns = days.flatMap((value) => [...shiftKeys(value).map((key) => ({ key, day: value, total: false })), { key: `${value}-T`, day: value, total: true }]);
  const valuesFor = (column: typeof columns[number]) => column.total ? shiftKeys(column.day).flatMap(inShift) : inShift(column.key);

  const viewButtons = onMode && <EpicToolbar>
    <ToolButton icon={<Table2 size={14} />} label="Table" pressed={mode === 'Table'} onClick={() => onMode('Table')} />
    <ToolButton icon={<BarChart3 size={14} />} label="Graph" pressed={mode === 'Graph'} onClick={() => onMode('Graph')} />
    <ToolButton icon={<Layers size={14} />} label="Cumulative" pressed={mode === 'Cumulative'} onClick={() => onMode('Cumulative')} />
    <span className="tool-divider" />
    <ToolButton icon={<TableProperties size={14} />} label="I/O Flowsheet" pressed={mode === 'I/O Flowsheet'} onClick={() => onMode('I/O Flowsheet')} />
  </EpicToolbar>;
  const dateBar = <EpicToolbar>
    <button className="icon-button" onClick={() => setDay(addDays(day, -1))} aria-label="Previous day"><ChevronLeft size={14} /></button>
    <input className="epic-date" type="date" value={day} onChange={(event) => event.target.value && setDay(event.target.value)} aria-label="Report date" />
    <button className="icon-button" onClick={() => setDay(addDays(day, 1))} aria-label="Next day"><ChevronRight size={14} /></button>
    <select className="epic-select" aria-label="Interval" defaultValue="Shift"><option>Shift</option><option>Hourly</option><option>24 Hour</option></select>
    {mode === 'Table' && <>
      <label className="tool-check"><input type="radio" checked={expanded} onChange={() => setExpanded(true)} />Expand All</label>
      <label className={expanded ? 'tool-check' : 'tool-check tool-pressed'}><input type="radio" checked={!expanded} onChange={() => setExpanded(false)} />Collapse All</label>
      <ToolCheck label="Daily Running Totals" checked={running} onChange={setRunning} />
    </>}
    <button className="icon-button icon-add" aria-label="Add I/O row" title="Add row"><Plus size={15} /></button>
    <button className="icon-button" aria-label="Report settings" title="Settings" disabled><Wrench size={14} /></button>
  </EpicToolbar>;

  const directionRows = (direction: Direction) => {
    const label = direction === 'intake' ? 'In' : 'Out';
    const rowTypes = types(direction);
    const typeRows = rowTypes.flatMap((type) => {
      const matching = (items: IoEntry[]) => items.filter((item) => item.direction === direction && item.type === type);
      const row = <tr key={type}>
        <th className="io-type">{type}{direction === 'intake' && type.startsWith('IV') && <small>(mL/kg/hr)</small>}<ChevronDown size={13} className="io-chevron" /></th>
        {columns.map((column) => { const values = matching(valuesFor(column)); return <td key={column.key} className={column.total ? 'io-total-col' : undefined}>{values.length ? sum(values).toLocaleString() : ''}</td>; })}
      </tr>;
      const detail = expanded ? matching(entries).filter((item) => columns.some((column) => !column.total && shiftOf(item.recordedAt).key === column.key)).map((item) => <tr key={item.id} className="io-detail">
        <th>{formatMonthDay(item.recordedAt)} {formatTime(item.recordedAt)}</th>
        {columns.map((column) => <td key={column.key} className={column.total ? 'io-total-col' : undefined}>{!column.total && shiftOf(item.recordedAt).key === column.key ? item.volumeMl : ''}</td>)}
      </tr>) : [];
      return [row, ...detail];
    });
    const total = <tr key="total" className="io-total-row">
      <th className="io-type"><strong>Total {direction === 'intake' ? 'Intake' : 'Output'}</strong><small>(mL/kg)</small></th>
      {columns.map((column) => { const value = sum(valuesFor(column).filter((item) => item.direction === direction)); return <td key={column.key} className={column.total ? 'io-total-col' : undefined}>{valuesFor(column).length ? <><strong>{value.toLocaleString()}</strong><small>{perKg(value)}</small></> : ''}</td>; })}
    </tr>;
    return <tbody className={`io-${direction}`}>{[...typeRows, total].map((row, index) => index === 0 ? <RowWithSide key="first" side={label} span={typeRows.length + 1} row={row} /> : row)}</tbody>;
  };
  const net = (items: IoEntry[]) => sum(items.filter((item) => item.direction === 'intake')) - sum(items.filter((item) => item.direction === 'output'));

  let body;
  if (mode === 'Table') {
    body = <div className="io-scroll"><table className="io-table">
      <thead>
        <tr><th className="io-side" /><th className="io-type" />{days.map((value) => <th key={value} colSpan={3} className="io-day">{dayLabel(value)}</th>)}</tr>
        <tr><th className="io-side" /><th className="io-type" />{columns.map((column) => <th key={column.key} className={column.total ? 'io-total-col' : 'io-shift'}>{column.total ? 'Daily Total' : shiftLabel[column.key.slice(-1) as 'D' | 'N']}</th>)}</tr>
      </thead>
      {directionRows('intake')}
      {directionRows('output')}
      <tbody className="io-net">
        <tr><th className="io-side" rowSpan={running ? 3 : 2}>Net</th><th className="io-type"><strong>I/O</strong></th>{columns.map((column) => <td key={column.key} className={column.total ? 'io-total-col io-strong' : 'io-strong'}>{valuesFor(column).length ? signed(net(valuesFor(column))) : ''}</td>)}</tr>
        {running && <tr><th className="io-type">Running Total</th>{columns.map((column) => <td key={column.key} className={column.total ? 'io-total-col' : undefined}>{signed(net(entries.filter((item) => shiftOf(item.recordedAt).day === column.day && (column.total || shiftOf(item.recordedAt).key <= column.key))))}</td>)}</tr>}
        <tr><th className="io-type">Since Admit</th>{columns.map((column) => <td key={column.key} className={column.total ? 'io-total-col' : undefined}>{signed(net(admitted(column.total ? `${column.day}-N` : column.key)))}</td>)}</tr>
      </tbody>
    </table></div>;
  } else if (mode === 'Graph') {
    const shifts = days.flatMap(shiftKeys);
    const max = Math.max(1, ...shifts.flatMap((key) => [sum(inShift(key).filter((item) => item.direction === 'intake')), sum(inShift(key).filter((item) => item.direction === 'output'))]));
    body = <div className="io-graph">
      <p className="io-legend"><span className="io-bar-in" /> Intake <span className="io-bar-out" /> Output (mL)</p>
      <div className="io-bars">{shifts.map((key) => {
        const intake = sum(inShift(key).filter((item) => item.direction === 'intake'));
        const output = sum(inShift(key).filter((item) => item.direction === 'output'));
        return <figure key={key}>
          <div className="io-bar-pair"><span className="io-bar-in" style={{ height: `${(intake / max) * 100}%` }} title={`Intake ${intake} mL`} /><span className="io-bar-out" style={{ height: `${(output / max) * 100}%` }} title={`Output ${output} mL`} /></div>
          <figcaption>{formatMonthDay(`${key.slice(0, 10)}T12:00:00`)}<small>{shiftLabel[key.slice(-1) as 'D' | 'N']}</small></figcaption>
        </figure>;
      })}</div>
    </div>;
  } else if (mode === 'Cumulative') {
    const shifts = [...new Set(entries.map((item) => shiftOf(item.recordedAt).key))].sort();
    body = <table className="flat-table io-cumulative"><thead><tr><th>SHIFT</th><th>INTAKE</th><th>OUTPUT</th><th>NET</th><th>CUMULATIVE INTAKE</th><th>CUMULATIVE OUTPUT</th><th>NET SINCE ADMIT</th></tr></thead><tbody>{shifts.map((key) => {
      const items = inShift(key);
      const before = admitted(key);
      return <tr key={key}><td>{formatMonthDay(`${key.slice(0, 10)}T12:00:00`)} {shiftLabel[key.slice(-1) as 'D' | 'N']}</td><td>{sum(items.filter((item) => item.direction === 'intake'))}</td><td>{sum(items.filter((item) => item.direction === 'output'))}</td><td>{signed(net(items))}</td><td>{sum(before.filter((item) => item.direction === 'intake'))}</td><td>{sum(before.filter((item) => item.direction === 'output'))}</td><td><strong>{signed(net(before))}</strong></td></tr>;
    })}</tbody></table>;
  } else {
    // Hourly documentation grid for the selected day, 07:00 to 06:00
    const hours = Array.from({ length: 24 }, (_, index) => {
      const date = new Date(`${day}T07:00:00`);
      date.setHours(date.getHours() + index);
      return localStamp(date.getTime()).slice(0, 13);
    });
    const rowsFor = (direction: Direction, defaults: string[]): GridRow[] => [...new Set([...defaults, ...types(direction)])].map((type) => ({
      key: `${direction}-${type}`, label: type,
      cells: Object.fromEntries(hours.map((hour) => { const items = entries.filter((item) => item.direction === direction && item.type === type && item.recordedAt.startsWith(hour)); return [hour, items.length ? { text: String(sum(items)) } : undefined]; })),
    }));
    body = <TimeGrid rowHeader="I/O" keepEmpty columns={hours.map((hour) => ({ key: hour, label: <><span>{formatMonthDay(`${hour}:00:00`)}</span><strong>{hour.slice(11)}00</strong></> }))} sections={[
      { title: 'Intake', rows: rowsFor('intake', ['P.O.', 'I.V.', 'IV Piggyback', 'Blood Products', 'Enteral / Tube Feeding']) },
      { title: 'Output', rows: rowsFor('output', ['Urine', 'Emesis', 'Stool', 'Drain']) },
    ]} />;
  }
  return <div className="io-report">{viewButtons}{dateBar}{body}</div>;
}

// First row of a section carries the In/Out label cell spanning the section
function RowWithSide({ side, span, row }: { side: string; span: number; row: ReactElement<{ children: ReactNode }> }) {
  return <tr>{<th className="io-side" rowSpan={span}>{side}</th>}{row.props.children}</tr>;
}

export function IntakeOutput({ chart, subtab }: ViewProps) {
  return <IoReport chart={chart} mode={subtab as IoMode} />;
}

