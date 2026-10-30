import { Check, Circle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { PatientChart } from '@app/contracts';
import { chartNow, flagOf, formatValue, labs, latestByCode, localStamp, nameOf, sig, vitals, withinHours, type ViewProps } from '../chartData';
import { formatDateTime, formatShort, formatTime } from '../format';
import { NoteText, StatusTag } from './shared';

type NavSection = { key: string; title: string; body: ReactNode; complete?: boolean };

const table = (headers: string[], rows: ReactNode[][]) => rows.length === 0 ? <p className="muted-text">None.</p> : <table className="flat-table"><thead><tr>{headers.map((header) => <th key={header}>{header.toUpperCase()}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody></table>;
const list = (items: ReactNode[]) => items.length === 0 ? <p className="muted-text">None.</p> : <ul className="detail-list">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>;

function admissionSections(chart: PatientChart, practitioners: Map<string, string>): NavSection[] {
  const { patient, encounter } = chart;
  const admitDay = encounter ? encounter.startedAt.slice(0, 10) : '';
  const hp = chart.notes.find((note) => note.type === 'H&P');
  const firstAssessment = [...chart.assessments].reverse();
  const firstTime = firstAssessment[0]?.recordedAt;
  return [
    { key: 'reason', title: 'Reason for admission', complete: Boolean(hp), body: <dl className="detail-meta">
      <div><dt>Reason</dt><dd>{encounter?.reason}</dd></div><div><dt>Admitted</dt><dd>{encounter ? formatDateTime(encounter.startedAt) : '—'}</dd></div>
      <div><dt>Attending</dt><dd>{nameOf(practitioners, patient.profile.attendingId)}</dd></div><div><dt>Principal problem</dt><dd>{chart.conditions.find((item) => item.principal)?.display}</dd></div>
      <div><dt>H&P</dt><dd>{hp ? `${hp.status === 'signed' ? 'Signed' : 'Pended'} by ${nameOf(practitioners, hp.authorId)} ${formatShort(hp.createdAt)}` : 'Not started'}</dd></div>
    </dl> },
    { key: 'allergies', title: 'Allergies', body: list(patient.allergies.map((item) => <strong>{item}</strong>)) },
    { key: 'home-meds', title: 'Prior to admission medications', body: table(['Medication', 'Sig', 'Admission action'], chart.medications.filter((med) => med.kind === 'home').map((med) => [<strong>{med.display}</strong>, sig(med), <><StatusTag status={med.status} label={med.status === 'active' ? 'Continue' : med.status === 'held' ? 'Hold' : 'Changed'} /><small>{med.comment}</small></>])) },
    { key: 'history', title: 'History', body: <div className="history-grid">{(['medical', 'surgical', 'family', 'social'] as const).map((kind) => <div key={kind}><h4>{kind[0].toUpperCase() + kind.slice(1)}</h4>{list(patient.history[kind])}</div>)}</div> },
    { key: 'problems', title: 'Problem list', body: table(['Problem', 'ICD-10', 'Noted'], chart.conditions.map((item) => [<>{item.display}{item.principal && <span className="principal-tag">Principal</span>}</>, item.code, <>{formatShort(item.notedAt)} <StatusTag status={item.status} /></>])) },
    { key: 'code', title: 'Code status and advance directives', body: <dl className="detail-meta"><div><dt>Code status</dt><dd>{patient.codeStatus}</dd></div><div><dt>Advance directive</dt><dd>{patient.demographics.advanceDirective}</dd></div><div><dt>Legal guardian</dt><dd>{patient.profile.legalGuardian}</dd></div></dl> },
    { key: 'orders', title: 'Admission orders', body: table(['Order', 'Category', 'Status'], chart.orders.filter((order) => order.orderedAt.slice(0, 10) === admitDay && order.status !== 'pended' && order.status !== 'signed-held').slice().reverse().map((order) => [<><strong>{order.display}</strong><small>{order.detail}</small></>, order.category, <StatusTag status={order.status} />])) },
    { key: 'assessment', title: 'Admission assessment', complete: Boolean(firstTime), body: firstTime ? <>{<p className="muted-text">Documented {formatDateTime(firstTime)} by {nameOf(practitioners, firstAssessment[0].performerId)}</p>}{table(['System', 'Finding'], firstAssessment.filter((item) => item.recordedAt === firstTime).map((item) => [item.group, <span className={item.abnormal ? 'text-abnormal' : undefined}>{item.finding}</span>]))}</> : <p className="muted-text">Not documented.</p> },
  ];
}

function roundingSections(chart: PatientChart, practitioners: Map<string, string>): NavSection[] {
  const now = chartNow(chart);
  const today = localStamp(now).slice(0, 10);
  const recentVitals = vitals(chart).filter((item) => withinHours(item.effectiveAt, now, 24));
  const io = chart.intakeOutput.filter((item) => withinHours(item.recordedAt, now, 24));
  const sum = (direction: string) => io.filter((item) => item.direction === direction).reduce((total, item) => total + item.volumeMl, 0);
  const progress = chart.notes.find((note) => note.type === 'Progress note');
  const plan = progress ? progress.text.slice(Math.max(0, progress.text.indexOf('ASSESSMENT'))) : '';
  const pended = chart.orders.filter((order) => order.status === 'pended');
  return [
    { key: 'vitals', title: 'Vital signs (24 h)', body: table(['Measure', 'Range', 'Latest'], latestByCode(recentVitals).map((latest) => {
      const values = recentVitals.filter((item) => item.code.code === latest.code.code).map((item) => item.value);
      return [latest.code.display, `${Math.min(...values)}–${Math.max(...values)} ${latest.unit}`, <span className={flagOf(latest) ? 'text-abnormal' : undefined}>{formatValue(latest)} {flagOf(latest)} · {formatTime(latest.effectiveAt)}</span>];
    })) },
    { key: 'io', title: 'Intake and output (24 h)', body: <dl className="detail-meta"><div><dt>Intake</dt><dd>{sum('intake')} mL</dd></div><div><dt>Output</dt><dd>{sum('output')} mL</dd></div><div><dt>Net</dt><dd>{sum('intake') - sum('output')} mL</dd></div></dl> },
    { key: 'labs', title: 'Labs today', body: table(['Test', 'Result', 'Reference', 'Time'], latestByCode(labs(chart).filter((item) => item.effectiveAt.startsWith(today))).map((item) => [item.code.display, <span className={flagOf(item) ? 'text-abnormal' : undefined}>{formatValue(item)} {item.unit} {flagOf(item)}</span>, `${item.referenceRange.low}–${item.referenceRange.high}`, formatTime(item.effectiveAt)])) },
    { key: 'ldas', title: 'Lines, drains, airways', body: list(chart.ldas.filter((item) => !item.removedAt).map((item) => <><strong>{item.type} — {item.site}</strong><small>{item.detail} · placed {formatShort(item.placedAt)}</small></>)) },
    { key: 'meds', title: 'Active medications', body: table(['Medication', 'Sig', 'Next due'], chart.medications.filter((med) => med.kind !== 'home' && (med.status === 'active' || med.status === 'held')).map((med) => {
      const next = chart.administrations.find((item) => item.medicationId === med.id && item.status === 'due');
      return [<><strong>{med.display}</strong>{med.status === 'held' && <StatusTag status="held" />}</>, sig(med), next ? formatShort(next.scheduledAt) : med.kind === 'prn' ? 'PRN' : '—'];
    })) },
    { key: 'plan', title: 'Assessment and plan', complete: Boolean(progress), body: progress ? <><p className="muted-text">From {progress.type.toLowerCase()} by {nameOf(practitioners, progress.authorId)}, {formatShort(progress.createdAt)}</p><NoteText text={plan} /></> : <p className="muted-text">No progress note yet.</p> },
    { key: 'sign', title: 'Orders to sign', complete: pended.length === 0, body: list(pended.map((order) => <><strong>{order.display}</strong><small>{order.detail}</small></>)) },
  ];
}

function transferSections(chart: PatientChart, practitioners: Map<string, string>): NavSection[] {
  const { patient, encounter } = chart;
  const handoff = chart.notes.find((note) => note.type === 'Handoff note' && note.service !== 'Nursing — 4 West') ?? chart.notes.find((note) => note.type === 'Handoff note');
  const held = chart.orders.filter((order) => order.status === 'signed-held' && order.releaseOn === 'Transfer');
  const morse = chart.assessments.find((item) => item.group === 'Fall risk (Morse)');
  return [
    { key: 'level', title: 'Current location and level of care', body: <dl className="detail-meta"><div><dt>Unit</dt><dd>{patient.profile.location}</dd></div><div><dt>Bed</dt><dd>{encounter?.room}</dd></div><div><dt>Telemetry</dt><dd>{chart.orders.some((order) => order.display === 'Telemetry monitoring' && order.status === 'active') ? 'Yes' : 'No'}</dd></div><div><dt>Code status</dt><dd>{patient.codeStatus}</dd></div></dl> },
    { key: 'handoff', title: 'Last transfer handoff', body: handoff ? <><p className="muted-text">{handoff.service} · {nameOf(practitioners, handoff.authorId)} · {formatShort(handoff.createdAt)}</p><NoteText text={handoff.text} /></> : <p className="muted-text">No transfers this admission.</p> },
    { key: 'orders', title: 'Transfer orders', complete: true, body: held.length ? list(held.map((order) => order.display)) : <p className="muted-text">No orders are held for transfer. No transfer is pending.</p> },
    { key: 'medrec', title: 'Transfer medication reconciliation', body: table(['Medication', 'Sig', 'Action'], chart.medications.filter((med) => med.kind !== 'home' && (med.status === 'active' || med.status === 'held')).map((med) => [<strong>{med.display}</strong>, sig(med), <StatusTag status={med.status} label={med.status === 'held' ? 'Remain held' : 'Continue'} />])) },
    { key: 'precautions', title: 'Precautions', body: <dl className="detail-meta"><div><dt>Isolation</dt><dd>{patient.profile.isolation}</dd></div><div><dt>Allergies</dt><dd>{patient.allergies.join(', ')}</dd></div><div><dt>Fall risk</dt><dd>{morse ? `Morse ${morse.finding}` : '—'}</dd></div></dl> },
  ];
}

function dischargeSections(chart: PatientChart, practitioners: Map<string, string>, onToggleTask: ViewProps['onToggleTask']): NavSection[] {
  const prescriptions = chart.orders.filter((order) => order.category === 'Medications' && (order.status === 'pended' || order.releaseOn === 'Discharge'));
  const followUps = chart.encounters.filter((item) => item.status === 'planned').sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const education = chart.assessments.filter((item) => item.group === 'Education');
  const summary = chart.notes.find((note) => note.type === 'Discharge summary');
  return [
    { key: 'readiness', title: 'Discharge readiness', complete: chart.tasks.every((task) => task.completed), body: <div className="checklist">{chart.tasks.map((task) => <label key={task.id}><input type="checkbox" checked={task.completed} onChange={() => onToggleTask(task)} />{task.label}<small>{task.completed ? `Complete · ${nameOf(practitioners, task.completedBy)}` : 'Pending'}</small></label>)}</div> },
    { key: 'medrec', title: 'Discharge medication reconciliation', body: <>
      <h4>Home medications</h4>{table(['Medication', 'Sig', 'Plan'], chart.medications.filter((med) => med.kind === 'home').map((med) => [<strong>{med.display}</strong>, sig(med), <><StatusTag status={med.status} label={med.status === 'active' ? 'Continue' : med.status === 'held' ? 'Hold — review' : 'Changed'} /><small>{med.comment}</small></>]))}
      <h4>New and changed prescriptions</h4>{table(['Prescription', 'Details', 'Status'], prescriptions.map((order) => [<strong>{order.display}</strong>, order.detail, <StatusTag status={order.status} label={order.status === 'pended' ? 'Needs signature' : 'Signed & held'} />]))}
    </> },
    { key: 'follow-up', title: 'Follow-up appointments', complete: followUps.length > 0, body: table(['Date', 'Clinic', 'Provider', 'Reason'], followUps.map((item) => [formatDateTime(item.startedAt), item.department, nameOf(practitioners, item.providerId), item.reason])) },
    { key: 'orders', title: 'Discharge orders', body: list(chart.orders.filter((order) => order.releaseOn === 'Discharge' && order.category !== 'Medications').map((order) => <><strong>{order.display}</strong><small>{order.detail}</small></>)) },
    { key: 'education', title: 'Patient education', complete: education.length > 0, body: list(education.slice().reverse().map((item) => <>{item.finding}<small>{formatShort(item.recordedAt)} · {nameOf(practitioners, item.performerId)}</small></>)) },
    { key: 'summary', title: 'Discharge summary', complete: summary?.status === 'signed', body: summary ? <><p className="muted-text"><StatusTag status={summary.status} /> {nameOf(practitioners, summary.authorId)} · {formatShort(summary.createdAt)}</p><NoteText text={summary.text} /></> : <p className="muted-text">Not started.</p> },
  ];
}

// A navigator walks through required sections; its table of contents tracks which ones have been reviewed.
export function Navigators({ chart, practitioners, subtab, onToggleTask }: ViewProps) {
  const [reviewed, setReviewed] = useState<Record<string, string[]>>({});
  const sections = subtab === 'Rounding Navigator' ? roundingSections(chart, practitioners)
    : subtab === 'Transfer Navigator' ? transferSections(chart, practitioners)
      : subtab === 'Discharge Navigator' ? dischargeSections(chart, practitioners, onToggleTask)
        : admissionSections(chart, practitioners);
  const done = (section: NavSection) => (reviewed[subtab] ?? []).includes(section.key);
  const toggle = (key: string) => setReviewed((current) => {
    const items = current[subtab] ?? [];
    return { ...current, [subtab]: items.includes(key) ? items.filter((item) => item !== key) : [...items, key] };
  });
  const count = sections.filter(done).length;
  return <div className="navigator-layout">
    <nav className="navigator-toc" aria-label={`${subtab} sections`}>
      <p className="navigator-progress"><strong>{count} of {sections.length}</strong> sections reviewed<span style={{ width: `${(count / sections.length) * 100}%` }} /></p>
      {sections.map((section) => <button key={section.key} className={done(section) ? 'selected-nav' : undefined} onClick={() => document.getElementById(`nav-${section.key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
        <span className="toc-row">{done(section) ? <Check size={13} /> : <Circle size={11} />}{section.title}</span>
        {section.complete === false && <span>Needs attention</span>}
      </button>)}
    </nav>
    <div className="navigator-content">
      <h2>{subtab}</h2>
      {sections.map((section) => <section key={section.key} id={`nav-${section.key}`} className={done(section) ? 'nav-section nav-reviewed' : 'nav-section'}>
        <header><h3>{section.title}</h3>{section.complete === false && <StatusTag status="due" label="Needs attention" />}<button className={done(section) ? undefined : 'primary'} onClick={() => toggle(section.key)}>{done(section) ? <><Check size={13} /> Reviewed</> : 'Mark as reviewed'}</button></header>
        {section.body}
      </section>)}
    </div>
  </div>;
}
