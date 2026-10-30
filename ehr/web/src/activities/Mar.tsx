import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { Administration, Medication } from '@app/contracts';
import { SummaryBar } from '@app/ui';
import { administrationLabel, administrationsFor, chartNow, initialsOf, localStamp, nameOf, sig, withinHours, type ViewProps } from '../chartData';
import { formatDay, formatDateTime, formatShort, formatTime } from '../format';
import { DetailPane, Empty, MedDetail, RecordBrowser, StatusTag } from './shared';

const dayOf = (stamp: string) => stamp.slice(0, 10);

function AdminChip({ item, practitioners }: { item: Administration; practitioners: Map<string, string> }) {
  return <span className={`mar-chip mar-${item.status}`} title={[administrationLabel[item.status], item.dose, item.comment, item.performerId && nameOf(practitioners, item.performerId)].filter(Boolean).join(' · ')}>
    <strong>{administrationLabel[item.status]}</strong>
    <span>{item.administeredAt ? `${formatTime(item.administeredAt)} ${initialsOf(practitioners, item.performerId)}` : item.status === 'due' ? formatTime(item.scheduledAt) : item.dose}</span>
  </span>;
}

function ScheduledMar({ chart, practitioners }: Pick<ViewProps, 'chart' | 'practitioners'>) {
  const meds = chart.medications.filter((med) => med.kind === 'scheduled');
  const admins = chart.administrations.filter((item) => meds.some((med) => med.id === item.medicationId));
  const days = [...new Set(admins.map((item) => dayOf(item.scheduledAt)))].sort();
  const [day, setDay] = useState(dayOf(localStamp(chartNow(chart))));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const today = admins.filter((item) => dayOf(item.scheduledAt) === day);
  const times = [...new Set(today.map((item) => formatTime(item.scheduledAt)))].sort();
  const rows = meds.filter((med) => today.some((item) => item.medicationId === med.id));
  const selected = rows.find((med) => med.id === selectedId) ?? rows[0];
  const step = (direction: number) => setDay(days[Math.min(days.length - 1, Math.max(0, days.indexOf(day) + direction))]);
  return <>
    <div className="mar-toolbar">
      <button onClick={() => step(-1)} disabled={days.indexOf(day) <= 0} aria-label="Previous day"><ChevronLeft size={14} /></button>
      <strong>{formatDay(`${day}T12:00:00`)}</strong>
      <button onClick={() => step(1)} disabled={days.indexOf(day) >= days.length - 1} aria-label="Next day"><ChevronRight size={14} /></button>
      <span className="mar-legend">{(['given', 'due', 'held'] as const).map((status) => <span key={status} className={`mar-chip mar-${status}`}><strong>{administrationLabel[status]}</strong></span>)}</span>
    </div>
    {rows.length === 0 ? <Empty title="No scheduled doses on this day" /> : <div className="mar-layout">
      <div className="time-grid-scroll"><table className="time-grid mar-grid">
        <thead><tr><th className="time-grid-label">MEDICATION</th>{times.map((time) => <th key={time}><strong>{time}</strong></th>)}</tr></thead>
        <tbody>{rows.map((med) => <tr key={med.id} className={med === selected ? 'record-selected' : undefined} onClick={() => setSelectedId(med.id)}>
          <th className="time-grid-label"><strong>{med.display}</strong><small>{sig(med)}</small>{med.status !== 'active' && <StatusTag status={med.status} />}</th>
          {times.map((time) => {
            const item = today.find((entry) => entry.medicationId === med.id && formatTime(entry.scheduledAt) === time);
            return <td key={time}>{item && <AdminChip item={item} practitioners={practitioners} />}</td>;
          })}
        </tr>)}</tbody>
      </table></div>
      {selected && <aside className="record-detail"><MedDetail med={selected} chart={chart} practitioners={practitioners} /></aside>}
    </div>}
  </>;
}

// Hours between doses for "every N hours" orders, used to say when a PRN can next be given
const intervalHours = (med: Medication) => Number(med.frequency.match(/every (\d+) hours/)?.[1] ?? 24);

export function Mar({ chart, practitioners, subtab }: ViewProps) {
  const now = chartNow(chart);
  if (subtab === 'Scheduled') return <><SummaryBar label="Scheduled">Scheduled doses by hour · hover a dose for details · select a row for its history</SummaryBar><ScheduledMar key={chart.patient.id} chart={chart} practitioners={practitioners} /></>;
  if (subtab === 'Continuous') {
    const infusions = chart.medications.filter((med) => med.kind === 'continuous');
    return <><SummaryBar label="Continuous">Infusions with bag, rate and verification events</SummaryBar>
      {infusions.length === 0 ? <Empty title="No continuous infusions" /> : <div className="lda-cards">{infusions.map((med) => {
        const events = administrationsFor(chart, med);
        const lastRunning = events.filter((item) => item.status !== 'stopped').at(-1);
        return <section key={med.id} className={med.status === 'active' ? 'lda-card' : 'lda-card lda-removed'}>
          <header><div><strong>{med.display}</strong><span>{med.route} · {med.indication}</span></div><StatusTag status={med.status} /></header>
          <dl className="detail-meta"><div><dt>Ordered</dt><dd>{med.dose}</dd></div><div><dt>{med.status === 'active' ? 'Current' : 'Last documented'}</dt><dd>{lastRunning?.dose ?? '—'}</dd></div><div><dt>Started</dt><dd>{formatDateTime(med.startedAt)}</dd></div><div><dt>Stopped</dt><dd>{med.endedAt ? formatDateTime(med.endedAt) : '—'}</dd></div>{med.comment && <div><dt>Comment</dt><dd>{med.comment}</dd></div>}</dl>
          <table className="detail-table"><thead><tr><th>TIME</th><th>EVENT</th><th>RATE / DOSE</th><th>BY</th></tr></thead><tbody>{[...events].reverse().map((item) => <tr key={item.id}>
            <td>{formatShort(item.scheduledAt)}</td><td><StatusTag status={item.status} label={administrationLabel[item.status]} />{item.comment && <small>{item.comment}</small>}</td><td>{item.dose}</td><td title={nameOf(practitioners, item.performerId)}>{initialsOf(practitioners, item.performerId)}</td>
          </tr>)}</tbody></table>
        </section>;
      })}</div>}</>;
  }
  if (subtab === 'PRN') {
    const rows = chart.medications.filter((med) => med.kind === 'prn');
    const given = (med: Medication) => administrationsFor(chart, med).filter((item) => item.status === 'given' && item.administeredAt);
    const lastGiven = (med: Medication) => given(med).at(-1)?.administeredAt ?? null;
    const nextEligible = (med: Medication) => {
      const last = lastGiven(med);
      if (!last) return 'Now';
      const next = new Date(last).getTime() + intervalHours(med) * 3_600_000;
      return next <= now ? 'Now' : formatShort(localStamp(next));
    };
    return <><SummaryBar label="PRN">As-needed medications · eligibility measured from the last dose given</SummaryBar><RecordBrowser key={subtab} rows={rows} empty="No PRN medications" columns={[
      { label: 'Medication', render: (med) => <><strong>{med.display}</strong><small>{sig(med)}</small></> },
      { label: 'Indication', render: (med) => med.indication, className: 'cell-clamp' },
      { label: 'Last given', render: (med) => lastGiven(med) ? formatShort(lastGiven(med)!) : '—' },
      { label: '24 h doses', render: (med) => String(given(med).filter((item) => withinHours(item.administeredAt!, now, 24)).length) },
      { label: 'Next eligible', render: (med) => med.status === 'active' ? <StatusTag status={nextEligible(med) === 'Now' ? 'active' : 'due'} label={nextEligible(med)} /> : <StatusTag status={med.status} /> },
    ]} detail={(med) => <MedDetail med={med} chart={chart} practitioners={practitioners} />} /></>;
  }
  if (subtab === 'Completed') {
    const rows = chart.medications.filter((med) => med.kind !== 'home' && (med.status === 'completed' || med.status === 'discontinued')).sort((a, b) => (b.endedAt ?? '').localeCompare(a.endedAt ?? ''));
    return <><SummaryBar label="Completed">One-time, completed and discontinued medications this admission</SummaryBar><RecordBrowser key={subtab} rows={rows} empty="No completed medications" columns={[
      { label: 'Medication', render: (med) => <><strong>{med.display}</strong><small>{sig(med)}</small></> },
      { label: 'Ended', render: (med) => med.endedAt ? formatShort(med.endedAt) : '—' },
      { label: 'Doses', render: (med) => String(administrationsFor(chart, med).filter((item) => item.status === 'given').length) },
      { label: 'Status', render: (med) => <StatusTag status={med.status} /> },
    ]} detail={(med) => med.kind === 'continuous' ? <DetailPane title={med.display} subtitle={sig(med)} status={med.status} meta={[['Started', formatDateTime(med.startedAt)], ['Stopped', med.endedAt ? formatDateTime(med.endedAt) : '—'], ['Comment', med.comment || '—']]} /> : <MedDetail med={med} chart={chart} practitioners={practitioners} />} /></>;
  }
  return null;
}
