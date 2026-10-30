import type { ReactNode } from 'react';
import { Panel } from '@app/ui';
import { byNewest, chartNow, flagOf, formatValue, labs, latestByCode, nameOf, vitals, withinHours, type ViewProps } from '../chartData';
import { formatShort, formatTime } from '../format';
import { StatusTag } from './shared';

const vitalOrder = ['temperature', 'heart-rate', 'systolic-bp', 'resp-rate', 'oxygen-sat', 'o2-flow', 'pain', 'weight'];

// Current-encounter overview: the panels a nurse checks at the start of a shift.
export function Summary({ chart, practitioners, onToggleTask }: ViewProps) {
  const now = chartNow(chart);
  const latestVitals = latestByCode(vitals(chart));
  const vital = (code: string) => latestVitals.find((item) => item.code.code === code);
  const diastolic = vital('diastolic-bp');
  const recentLabs = latestByCode(labs(chart).filter((item) => withinHours(item.effectiveAt, now, 36))).sort((a, b) => Number(Boolean(flagOf(b))) - Number(Boolean(flagOf(a))));
  const due = chart.administrations.filter((item) => item.status === 'due').sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)).slice(0, 8);
  const io24 = chart.intakeOutput.filter((item) => withinHours(item.recordedAt, now, 24));
  const total = (direction: 'intake' | 'output') => io24.filter((item) => item.direction === direction).reduce((sum, item) => sum + item.volumeMl, 0);
  const activeLdas = chart.ldas.filter((item) => !item.removedAt);
  const events: { at: string; kind: string; text: ReactNode; by: string | null }[] = [
    ...chart.notes.map((note) => ({ at: note.createdAt, kind: note.type, text: note.text.split('\n').find((line) => line.trim().length > 40) ?? note.text.slice(0, 140), by: note.authorId })),
    ...chart.administrations.filter((item) => item.administeredAt && item.status !== 'due').map((item) => {
      const med = chart.medications.find((entry) => entry.id === item.medicationId);
      return { at: item.administeredAt as string, kind: 'Medication', text: <><strong>{med?.display}</strong> {item.dose} — {item.status.replace('-', ' ')}{item.comment && `. ${item.comment}`}</>, by: item.performerId };
    }),
    ...chart.reports.map((report) => ({ at: report.performedAt, kind: 'Result', text: <><strong>{report.display}</strong> — {report.impression.split('\n')[0]}</>, by: report.orderedById })),
  ].filter((event) => withinHours(event.at, now, 24)).sort(byNewest((event) => event.at)).slice(0, 14);

  return <div className="summary-board">
    <Panel title="Vital signs">
      <div className="vital-tiles">{vitalOrder.map((code) => {
        const item = vital(code);
        if (!item) return null;
        const isBp = code === 'systolic-bp';
        const flag = flagOf(item) || (isBp && diastolic ? flagOf(diastolic) : '');
        return <div key={code} className={flag ? 'vital-tile cell-abnormal' : 'vital-tile'}>
          <span>{isBp ? 'Blood pressure' : item.code.display}</span>
          <strong>{isBp && diastolic ? `${item.value}/${diastolic.value}` : formatValue(item)}<small>{item.code.code === 'o2-flow' && item.value === 0 ? '' : item.unit}</small>{flag && <b className="cell-flag">{flag}</b>}</strong>
          <em>{formatShort(item.effectiveAt)}</em>
        </div>;
      })}</div>
    </Panel>
    <Panel title="Active problems">
      <ul className="clean-list">{chart.conditions.filter((item) => item.status === 'active').map((item) => <li key={item.id}><strong>{item.display}{item.principal && <span className="principal-tag">Principal</span>}</strong><span>{item.code} · noted {formatShort(item.notedAt)}</span></li>)}</ul>
    </Panel>
    <Panel title="Medications due">
      {due.length === 0 ? <p className="panel-empty">No doses due.</p> : <ul className="clean-list">{due.map((item) => {
        const med = chart.medications.find((entry) => entry.id === item.medicationId);
        return <li key={item.id} className="due-row"><time>{formatTime(item.scheduledAt)}</time><div><strong>{med?.display}</strong><span>{item.dose} · {med?.route}</span></div></li>;
      })}</ul>}
    </Panel>
    <Panel title="Recent results (36 h)">
      <table className="compact-table"><tbody>{recentLabs.map((item) => <tr key={item.id} className={flagOf(item) ? 'cell-abnormal' : undefined}><th>{item.code.display}</th><td>{formatValue(item)} {item.unit}{flagOf(item) && <b className="cell-flag">{flagOf(item)}</b>}</td><td>{formatShort(item.effectiveAt)}</td></tr>)}</tbody></table>
    </Panel>
    <Panel title="Intake & output (24 h)">
      <div className="io-totals"><div><span>Intake</span><strong>{total('intake')} mL</strong></div><div><span>Output</span><strong>{total('output')} mL</strong></div><div><span>Net</span><strong>{total('intake') - total('output') > 0 ? '+' : ''}{total('intake') - total('output')} mL</strong></div></div>
    </Panel>
    <Panel title="Lines, drains, airways">
      {activeLdas.length === 0 ? <p className="panel-empty">No active LDAs.</p> : <ul className="clean-list">{activeLdas.map((item) => <li key={item.id}><strong>{item.type} — {item.site}</strong><span>{item.detail} · day {Math.floor((now - new Date(item.placedAt).getTime()) / 86_400_000) + 1}</span></li>)}</ul>}
    </Panel>
    <Panel title="Event log (24 h)">
      <div className="event-log">{events.map((event, index) => <div className="event" key={index}><span className="event-time">{formatShort(event.at)}</span><div><StatusTag status="neutral" label={event.kind} /><p>{event.text}</p><small>{nameOf(practitioners, event.by)}</small></div></div>)}</div>
    </Panel>
    <Panel title="Discharge checklist">
      <div className="checklist">{chart.tasks.map((task) => <label key={task.id}><input type="checkbox" checked={task.completed} onChange={() => onToggleTask(task)} />{task.label}<small>{task.completed ? `Complete · ${nameOf(practitioners, task.completedBy)}` : 'Pending'}</small></label>)}</div>
    </Panel>
    <Panel title="Care team">
      <ul className="clean-list">{chart.assignments.filter((item) => !item.endedAt).map((item) => <li key={item.id}><strong>{nameOf(practitioners, item.practitionerId)}</strong><span>{item.practitionerId === chart.patient.profile.attendingId ? 'Attending' : item.practitionerId.startsWith('nurse') ? 'Primary nurse' : 'Care team'} · since {formatShort(item.startedAt)}</span></li>)}</ul>
    </Panel>
  </div>;
}
