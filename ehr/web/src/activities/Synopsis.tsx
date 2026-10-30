import type { Observation } from '@app/contracts';
import { SummaryBar } from '@app/ui';
import { administrationsFor, encounterDays, flagOf, formatNumber, groupBy, labs, trendableLabs, vitals, type ViewProps } from '../chartData';
import { formatMonthDay } from '../format';
import { SectionHeader, TimeGrid, type GridCell, type GridRow } from './shared';
import { TrendChart } from './TrendChart';

const onDay = (stamp: string, day: string) => stamp.startsWith(day);

// Range of a vital on one day, flagged if any value that day was out of range
function rangeCell(items: Observation[], kind: 'range' | 'max' | 'min' | 'last'): GridCell | undefined {
  if (items.length === 0) return undefined;
  const values = items.map((item) => item.value);
  const flag = items.some((item) => flagOf(item)) ? '!' : '';
  const sorted = [...items].sort((a, b) => a.effectiveAt.localeCompare(b.effectiveAt));
  const format = (value: number) => formatNumber(items[0].code.code, value);
  const text = kind === 'max' ? format(Math.max(...values)) : kind === 'min' ? format(Math.min(...values)) : kind === 'last' ? format(sorted[sorted.length - 1].value) : `${format(Math.min(...values))}–${format(Math.max(...values))}`;
  return { text, flag: kind === 'last' ? flagOf(sorted[sorted.length - 1]) : flag };
}

// Admission at a glance: one column per hospital day, plus trend spotlights for the problems driving the stay.
export function Synopsis({ chart }: ViewProps) {
  const days = encounterDays(chart);
  const columns = days.map((day, index) => ({ key: day, label: <><span>Day {index + 1}</span><strong>{formatMonthDay(`${day}T12:00:00`)}</strong></> }));
  const perDay = (items: Observation[], kind: Parameters<typeof rangeCell>[1]) => Object.fromEntries(days.map((day) => [day, rangeCell(items.filter((item) => onDay(item.effectiveAt, day)), kind)]));
  const vitalItems = vitals(chart);
  const vitalRow = (code: string, label: string, kind: Parameters<typeof rangeCell>[1]): GridRow => ({ key: code, label, cells: perDay(vitalItems.filter((item) => item.code.code === code), kind) });
  const stayLabs = labs(chart).filter((item) => item.effectiveAt >= days[0]);
  const labGroups = groupBy(stayLabs, (item) => item.code.code).filter(([code, items]) => code !== 'poc-glucose' && (items.length > 1 || items.some((item) => flagOf(item))));
  const io = (direction: 'intake' | 'output') => Object.fromEntries(days.map((day) => {
    const total = chart.intakeOutput.filter((item) => item.direction === direction && onDay(item.recordedAt, day)).reduce((sum, item) => sum + item.volumeMl, 0);
    return [day, total ? { text: String(total) } : undefined];
  }));
  const net = Object.fromEntries(days.map((day) => {
    const items = chart.intakeOutput.filter((item) => onDay(item.recordedAt, day));
    const value = items.reduce((sum, item) => sum + (item.direction === 'intake' ? item.volumeMl : -item.volumeMl), 0);
    return [day, items.length ? { text: `${value > 0 ? '+' : ''}${value}` } : undefined];
  }));
  const medRows: GridRow[] = chart.medications.filter((med) => med.kind !== 'home').flatMap((med) => {
    const events = administrationsFor(chart, med).filter((item) => item.status !== 'due');
    if (events.length === 0) return [];
    return [{ key: med.id, label: med.display, detail: med.dose, cells: Object.fromEntries(days.map((day) => {
      const today = events.filter((item) => onDay(item.scheduledAt, day));
      const given = today.filter((item) => item.status === 'given').length;
      const held = today.filter((item) => item.status === 'held' || item.status === 'refused').length;
      const other = today.length - given - held;
      const text = [given && `${given} given`, held && `${held} held`, other && `${other} events`].filter(Boolean).join(', ');
      return [day, text ? { text, abnormal: held > 0 } : undefined];
    })) }];
  });
  const weight = vitalItems.filter((item) => item.code.code === 'weight');
  const spotlights = [...trendableLabs(stayLabs, 3).map(([, items]) => items), ...(weight.length > 1 ? [weight] : [])];

  return <>
    <SummaryBar label="Synopsis">Day {days.length} of admission · daily ranges (! = any value out of range) · labs show the day’s last value</SummaryBar>
    {spotlights.length > 0 && <><SectionHeader title="Spotlights" /><div className="graph-grid synopsis-spotlights">{spotlights.map((items) => <TrendChart key={items[0].code.code} series={items} />)}</div></>}
    <TimeGrid rowHeader="Hospital day" columns={columns} sections={[
      { title: 'Vital signs', rows: [vitalRow('temperature', 'Temp max (°C)', 'max'), vitalRow('heart-rate', 'Heart rate', 'range'), vitalRow('systolic-bp', 'Systolic BP', 'range'), vitalRow('resp-rate', 'Resp rate', 'range'), vitalRow('oxygen-sat', 'SpO2 min (%)', 'min'), vitalRow('o2-flow', 'O2 max (L/min)', 'max'), vitalRow('pain', 'Pain max', 'max'), vitalRow('weight', 'Weight (kg)', 'last')] },
      { title: 'Labs', rows: labGroups.map(([code, items]) => ({ key: code, label: items[0].code.display, detail: items[0].unit, cells: perDay(items, 'last') })) },
      { title: 'Intake & output (mL)', rows: [{ key: 'in', label: 'Intake', cells: io('intake') }, { key: 'out', label: 'Output', cells: io('output') }, { key: 'net', label: 'Net', cells: net }] },
      { title: 'Medications', rows: medRows },
    ]} />
  </>;
}
