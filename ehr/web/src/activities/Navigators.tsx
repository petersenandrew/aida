import { CircleHelp, Cigarette, ClipboardList, Edit3, FileText, HeartPulse, LogOut, Mail, Play, Printer, Scissors, Share2, Stethoscope, UserRound, Link2, Syringe, Bell, ListChecks, Pill, CalendarDays, Clock } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { PatientChart } from '@app/contracts';
import { groupBy, nameOf, sig, type ViewProps } from '../chartData';
import { formatDateTime, formatDay, formatShort } from '../format';
import { AdlHistory, MedicalHistory, SubstanceHistory, SurgicalHistory } from './History';
import { EpicLink, EpicSection, EpicToolbar, Fields, NoteText, StatusTag, ToolButton, type Accent } from './shared';

// One navigator section: its short name in the left menu, and the section on the right
type NavItem = { menu: string; title: string; accent: Accent; icon?: ReactNode; editable?: boolean; refresh?: boolean; collapsible?: boolean; body?: ReactNode };
type NavGroup = { heading?: string; items: NavItem[] };

const table = (headers: string[], rows: ReactNode[][], empty = 'None.') => rows.length === 0 ? <p className="muted-text">{empty}</p> : <table className="epic-history-table"><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody></table>;
const noteBody = (chart: PatientChart, pattern: RegExp, practitioners: Map<string, string>, empty: string) => {
  const note = chart.notes.find((item) => pattern.test(item.type));
  return note ? <><p className="muted-text">{note.type} · {nameOf(practitioners, note.authorId)} · {formatShort(note.createdAt)} <StatusTag status={note.status} /></p><NoteText text={note.text} /></> : <p className="muted-text">{empty}</p>;
};
const homeMeds = (chart: PatientChart) => chart.medications.filter((med) => med.kind === 'home');
const followUps = (chart: PatientChart) => chart.encounters.filter((item) => item.status === 'planned').sort((a, b) => a.startedAt.localeCompare(b.startedAt));

function DischargeStatus({ chart, practitioners, onToggleTask }: Pick<ViewProps, 'chart' | 'practitioners' | 'onToggleTask'>) {
  const [planning, setPlanning] = useState(false);
  if (!planning) return <button className="tool-button" onClick={() => setPlanning(true)}><Play size={12} />Start Planning</button>;
  return <>
    <Fields items={[['Expected Discharge Date', chart.patient.profile.expectedDischarge], ['Discharge Disposition', ''], ['Transportation', ''], ['Discharge Readiness', `${chart.tasks.filter((task) => task.completed).length} of ${chart.tasks.length} complete`]]} />
    <div className="checklist">{chart.tasks.map((task) => <label key={task.id}><input type="checkbox" checked={task.completed} onChange={() => onToggleTask(task)} />{task.label}<small>{task.completed ? `Complete · ${nameOf(practitioners, task.completedBy)}` : 'Pending'}</small></label>)}</div>
  </>;
}

function dischargeGroups({ chart, practitioners, onOpen, onToggleTask }: ViewProps): NavGroup[] {
  const { patient } = chart;
  const name = (id: string | null) => nameOf(practitioners, id);
  const dischargeOrders = chart.orders.filter((order) => order.releaseOn === 'Discharge');
  const prescriptions = chart.orders.filter((order) => order.category === 'Medications' && (order.status === 'pended' || order.releaseOn === 'Discharge'));
  const pendingResults = [...chart.reports.filter((report) => report.status !== 'final').map((report) => [report.display, report.category, report.status] as ReactNode[]), ...chart.orders.filter((order) => ['Labs', 'Imaging'].includes(order.category) && order.status === 'active').map((order) => [order.display, order.category, 'Ordered'] as ReactNode[])];
  const medRec = <>
    <h4 className="epic-subhead">Prior to Admission Medications</h4>
    {table(['Medication', 'Sig', 'Discharge Action', 'Comment'], homeMeds(chart).map((med) => [<strong>{med.display}</strong>, sig(med), <StatusTag status={med.status} label={med.status === 'active' ? 'Continue' : med.status === 'held' ? 'Hold — needs review' : 'Changed'} />, med.comment]))}
    <h4 className="epic-subhead">New and Changed Prescriptions</h4>
    {table(['Prescription', 'Details', 'Status'], prescriptions.map((order) => [<strong>{order.display}</strong>, order.detail, <StatusTag status={order.status} label={order.status === 'pended' ? 'Needs signature' : 'Signed & held'} />]))}
  </>;
  return [
    { heading: 'Patient Information', items: [
      { menu: 'BestPractice', title: 'BestPractice Advisories', accent: 'slate', icon: <Bell size={13} />, editable: true, refresh: true, body: <p>No advisories to address.</p> },
      { menu: 'Pt Demographics', title: 'Patient Demographics', accent: 'teal', icon: <FileText size={13} />, refresh: true, collapsible: true, body: <Fields items={[['Preferred Name', patient.demographics.preferredName], ['Address', patient.demographics.address], ['Phone', patient.demographics.phone], ['Preferred Language', patient.profile.language], ['Interpreter Needed', patient.demographics.interpreterNeeded ? 'Yes' : 'No'], ['Primary Care Provider', patient.demographics.primaryCareProvider], ['Preferred Pharmacy', patient.demographics.preferredPharmacy], ['Primary Coverage', patient.profile.primaryCoverage], ['Emergency Contact', patient.demographics.emergencyContacts.map((item) => `${item.name} (${item.relationship}) ${item.phone}`).join('; ')]]} /> },
      { menu: 'Immunization Su...', title: 'Immunization Summary', accent: 'teal', icon: <Syringe size={13} />, refresh: true, collapsible: true, body: table(['Immunization', 'Status', 'Last Given'], [['COVID-19', patient.profile.covidVaccine, ''], ['Influenza', '', ''], ['Pneumococcal', '', '']]) },
      { menu: 'Discharge Status', title: 'Discharge Status', accent: 'green', icon: <LogOut size={13} />, editable: true, body: <DischargeStatus chart={chart} practitioners={practitioners} onToggleTask={onToggleTask} /> },
    ] },
    { heading: 'Med Reconciliation', items: [
      { menu: 'Orders', title: 'Orders', accent: 'olive', icon: <Link2 size={13} />, refresh: true, body: <EpicLink external onClick={() => onOpen('Orders', 'Signed & Held')}>Link to Discharge Orders</EpicLink> },
      { menu: 'Discharge Order', title: 'Discharge Order Only', accent: 'purple', icon: <ClipboardList size={13} />, editable: true, body: <>
        <EpicToolbar><ToolButton icon={<Edit3 size={13} />} label="Edit Multiple" disabled /><ToolButton icon={<Share2 size={13} />} label="Routing" /><ToolButton icon={<Stethoscope size={13} />} label="Dx Association" disabled /><ToolButton label="Release Held Pended Orders" disabled /></EpicToolbar>
        <div className="discharge-order-bar"><select className="epic-select" defaultValue="Standard" aria-label="Order mode"><option>Standard</option><option>Verbal</option><option>Per Protocol</option></select><ToolButton icon={<UserRound size={13} />} label="Providers" /><span className="toolbar-spacer" /><ToolButton label="Clear All Orders" disabled={dischargeOrders.length === 0} /><ToolButton label="Save Work" disabled={dischargeOrders.length === 0} /><ToolButton label="Sign" disabled={dischargeOrders.length === 0} /></div>
        {dischargeOrders.length > 0 && table(['Order', 'Details', 'Status'], dischargeOrders.map((order) => [<strong>{order.display}</strong>, order.detail, <StatusTag status={order.status} label={order.status === 'signed-held' ? 'Signed & held' : undefined} />]))}
      </> },
      { menu: 'Discharge to Hos...', title: 'Discharge to Hospice', accent: 'olive', icon: <Link2 size={13} />, refresh: true, body: <EpicLink external onClick={() => onOpen('Navigators', 'Inpatient Hospice')}>Link to Discharge/Readmit to Inpatient Hospice</EpicLink> },
      { menu: 'Return to Rehab', title: 'Return to Rehab from Acute Care', accent: 'olive', icon: <Link2 size={13} />, refresh: true, body: <EpicLink external>Link to Discharge/Readmit to Leave of Absence</EpicLink> },
    ] },
    { heading: 'Patient Instructions', items: [
      { menu: 'DCP Patient Note', title: 'Discharge Planner Patient Note', accent: 'teal', icon: <FileText size={13} />, refresh: true, collapsible: true, body: noteBody(chart, /care coordination|discharge plan/i, practitioners, 'No discharge planner note.') },
      { menu: 'OP Insulin Instru...', title: 'Outpatient Insulin Instructions', accent: 'olive', icon: <Link2 size={13} />, refresh: true, body: <EpicLink external>View/Edit Outpatient Insulin Instructions for Patient</EpicLink> },
      { menu: "Addt'l Pt. Instructi...", title: 'Discharge Instructions', accent: 'blue', icon: <ClipboardList size={13} />, editable: true, body: <>
        <h4 className="epic-subhead">Activity</h4><p>{chart.orders.filter((order) => order.category === 'Activity' && order.status !== 'discontinued').map((order) => order.display).join('; ') || '—'}</p>
        <h4 className="epic-subhead">Diet</h4><p>{chart.orders.filter((order) => order.category === 'Diet' && order.status !== 'discontinued').map((order) => order.display).join('; ') || '—'}</p>
        <h4 className="epic-subhead">Patient Education</h4>{table(['Topic', 'Documented'], chart.assessments.filter((item) => item.group === 'Education').map((item) => [item.finding, `${formatShort(item.recordedAt)} · ${name(item.performerId)}`]), 'No education documented.')}
        <h4 className="epic-subhead">Additional Instructions</h4><textarea className="epic-textarea" rows={3} placeholder="Type additional patient instructions" />
      </> },
      { menu: 'Follow-Up', title: 'Follow-up', accent: 'blue', icon: <CalendarDays size={13} />, editable: true, body: table(['Follow-up / Service', 'Status'], chart.orders.filter((order) => order.category === 'Referrals' && order.status !== 'discontinued').map((order) => [<strong>{order.display}</strong>, order.detail]), 'No follow-up entered.') },
      { menu: 'Scheduled Appts', title: 'Scheduled Appointments', accent: 'blue', icon: <Clock size={13} />, refresh: true, body: table(['Date / Time', 'Department', 'Provider', 'Visit Type'], followUps(chart).map((item) => [formatDateTime(item.startedAt), item.department, name(item.providerId), item.type]), 'No future appointments.') },
    ] },
    { heading: 'Discharge Order Review', items: [
      { menu: 'Med Rec Review', title: 'Med Rec Review', accent: 'purple', icon: <Pill size={13} />, refresh: true, body: medRec },
      { menu: 'Discharge Order...', title: 'Discharge Order Review', accent: 'purple', icon: <ListChecks size={13} />, refresh: true, body: table(['Order', 'Category', 'Status'], dischargeOrders.map((order) => [<strong>{order.display}</strong>, order.category, <StatusTag status={order.status} label={order.status === 'signed-held' ? 'Signed & held' : undefined} />]), 'No discharge orders.') },
      { menu: 'Discharge Rpt', title: 'Discharge Report', accent: 'slate', icon: <Printer size={13} />, refresh: true, body: <><Fields items={[['Principal Problem', chart.conditions.find((item) => item.principal)?.display ?? ''], ['Attending', name(patient.profile.attendingId)], ['Admitted', chart.encounter ? formatDateTime(chart.encounter.startedAt) : ''], ['Expected Discharge', patient.profile.expectedDischarge]]} /><ToolButton icon={<Printer size={13} />} label="Preview AVS" /></> },
      { menu: 'Edit AHS Med List', title: 'Edit AHS Med List', accent: 'purple', icon: <Pill size={13} />, editable: true, body: table(['Medication', 'Instructions', 'Patient Comment'], homeMeds(chart).filter((med) => med.status !== 'discontinued').map((med) => [<strong>{med.display}</strong>, sig(med), <input className="epic-input" aria-label={`Comment for ${med.display}`} />])) },
    ] },
    { heading: 'Discharge Summary', items: [
      { menu: 'Hospital Course', title: 'Hospital Course', accent: 'blue', icon: <FileText size={13} />, editable: true, body: noteBody(chart, /discharge summary|progress/i, practitioners, 'No hospital course documented.') },
      { menu: 'Problem List', title: 'Problem List', accent: 'purple', icon: <HeartPulse size={13} />, editable: true, body: table(['Problem', 'Code', 'Noted', 'Status'], chart.conditions.map((item) => [<>{item.display}{item.principal && <span className="principal-tag">Principal</span>}</>, item.code, formatDay(item.notedAt), <StatusTag status={item.status} />])) },
      { menu: 'Unresulted Lab/...', title: 'Unresulted Labs/Tests', accent: 'slate', icon: <ClipboardList size={13} />, refresh: true, body: table(['Test', 'Type', 'Status'], pendingResults, 'No unresulted labs or tests.') },
      { menu: 'DC Sum Default...', title: 'DC Sum Default Text', accent: 'slate', icon: <FileText size={13} />, editable: true, collapsible: true, body: <p className="muted-text">Default discharge summary text will appear here.</p> },
      { menu: "DC Sum Add CC's", title: "DC Sum Add CC's", accent: 'slate', icon: <Mail size={13} />, editable: true, body: table(['Recipient', 'Role'], [[patient.demographics.primaryCareProvider, 'Primary Care Provider']]) },
      { menu: 'Discharge Summ...', title: 'Discharge Summary', accent: 'blue', icon: <FileText size={13} />, editable: true, body: noteBody(chart, /discharge summary/i, practitioners, 'Not started.') },
    ] },
  ];
}

function admissionGroups({ chart, practitioners }: ViewProps): NavGroup[] {
  const active = chart.orders.filter((order) => order.status === 'active');
  return [{ items: [
    { menu: 'History', title: 'History', accent: 'magenta', icon: <ClipboardList size={13} />, editable: true, body: <div className="nested-sections">
      <EpicSection title="Medical History" accent="magenta" icon={<HeartPulse size={13} />}><MedicalHistory chart={chart} /></EpicSection>
      <EpicSection title="Surgical History" accent="magenta" icon={<Scissors size={13} />}><SurgicalHistory chart={chart} /></EpicSection>
      <EpicSection title="Social History" accent="magenta" icon={<Cigarette size={13} />}><SubstanceHistory chart={chart} /><AdlHistory /></EpicSection>
    </div> },
    { menu: 'Review Current Orders', title: 'Review Current Orders', accent: 'green', icon: <ListChecks size={13} />, refresh: true, body: groupBy(active, (order) => order.category).map(([category, orders]) => <div key={category}><h4 className="epic-subhead">{category}</h4>{table(['Order', 'Details', 'Ordered'], orders.map((order) => [<strong>{order.display}</strong>, order.detail, `${formatShort(order.orderedAt)} · ${nameOf(practitioners, order.orderedById)}`]))}</div>) },
    { menu: 'Review Home Meds', title: 'Review Home Meds', accent: 'purple', icon: <Pill size={13} />, editable: true, body: <>{table(['Medication', 'Sig', 'Last Dose', 'Taking?'], homeMeds(chart).map((med) => [<strong>{med.display}</strong>, sig(med), '', med.status === 'discontinued' ? 'Not Taking' : 'Taking']))}<ToolButton label="Mark as Reviewed" /></> },
    { menu: 'Reorder Home Medic...', title: 'Reorder Home Medications', accent: 'purple', icon: <Pill size={13} />, body: table(['Medication', 'Sig', 'Order', 'Do Not Order'], homeMeds(chart).map((med) => [<strong>{med.display}</strong>, sig(med), <input type="radio" name={`reorder-${med.id}`} aria-label="Order" />, <input type="radio" name={`reorder-${med.id}`} aria-label="Do not order" />])) },
    { menu: 'Order Sets', title: 'Order Sets', accent: 'green', icon: <ClipboardList size={13} />, body: <div className="composer-search"><input placeholder="Search order sets" aria-label="Search order sets" /></div> },
  ] }];
}

function transferGroups({ chart, practitioners }: ViewProps): NavGroup[] {
  const { patient, encounter } = chart;
  const handoff = chart.notes.find((note) => /handoff/i.test(note.type));
  const held = chart.orders.filter((order) => order.status === 'signed-held' && order.releaseOn === 'Transfer');
  return [
    { heading: 'Patient Information', items: [
      { menu: 'BestPractice', title: 'BestPractice Advisories', accent: 'slate', icon: <Bell size={13} />, refresh: true, body: <p>No advisories to address.</p> },
      { menu: 'Level of Care', title: 'Current Location and Level of Care', accent: 'teal', icon: <FileText size={13} />, body: <Fields items={[['Unit', patient.profile.location], ['Bed', encounter?.room ?? ''], ['Patient Class', encounter?.type ?? ''], ['Code Status', patient.codeStatus]]} /> },
      { menu: 'Precautions', title: 'Precautions', accent: 'orange', icon: <Bell size={13} />, body: <Fields items={[['Isolation', patient.profile.isolation], ['Allergies', patient.allergies.join(', ') || 'NKA'], ['Fall Risk', chart.assessments.find((item) => /fall/i.test(item.group))?.finding ?? '']]} /> },
    ] },
    { heading: 'Transfer', items: [
      { menu: 'Bed Request', title: 'Bed Request', accent: 'green', icon: <ClipboardList size={13} />, editable: true, body: <Fields items={[['Requested Unit', ''], ['Level of Care', ''], ['Telemetry', ''], ['Status', 'No request']]} /> },
      { menu: 'Transfer Med Rec', title: 'Transfer Medication Reconciliation', accent: 'purple', icon: <Pill size={13} />, body: table(['Medication', 'Sig', 'Action'], chart.medications.filter((med) => med.kind !== 'home' && (med.status === 'active' || med.status === 'held')).map((med) => [<strong>{med.display}</strong>, sig(med), <StatusTag status={med.status} label={med.status === 'held' ? 'Remain held' : 'Continue'} />])) },
      { menu: 'Transfer Orders', title: 'Transfer Orders', accent: 'green', icon: <ListChecks size={13} />, refresh: true, body: table(['Order', 'Details'], held.map((order) => [<strong>{order.display}</strong>, order.detail]), 'No orders are held for transfer.') },
      { menu: 'Handoff Report', title: 'Handoff Report', accent: 'blue', icon: <FileText size={13} />, editable: true, body: handoff ? <><p className="muted-text">{handoff.service} · {nameOf(practitioners, handoff.authorId)} · {formatShort(handoff.createdAt)}</p><NoteText text={handoff.text} /></> : <p className="muted-text">No handoff documented.</p> },
    ] },
  ];
}

function hospiceGroups({ chart, onOpen }: ViewProps): NavGroup[] {
  const { patient } = chart;
  return [
    { heading: 'Patient Information', items: [
      { menu: 'BestPractice', title: 'BestPractice Advisories', accent: 'slate', icon: <Bell size={13} />, refresh: true, body: <p>No advisories to address.</p> },
      { menu: 'Goals of Care', title: 'Goals of Care', accent: 'teal', icon: <HeartPulse size={13} />, editable: true, body: <Fields items={[['Code Status', patient.codeStatus], ['Advance Directive', patient.demographics.advanceDirective], ['Health Care Agent', patient.profile.legalGuardian], ['Goals of Care Discussion', '']]} /> },
      { menu: 'Hospice Eligibility', title: 'Hospice Eligibility', accent: 'teal', icon: <ListChecks size={13} />, editable: true, body: <Fields items={[['Terminal Diagnosis', ''], ['Prognosis 6 Months or Less', ''], ['Certifying Physician', ''], ['Election Date', '']]} /> },
    ] },
    { heading: 'Hospice Admission', items: [
      { menu: 'Hospice Agency', title: 'Hospice Agency', accent: 'green', icon: <UserRound size={13} />, editable: true, body: <Fields items={[['Agency', ''], ['Phone', ''], ['Level of Care', ''], ['Referral Date', '']]} /> },
      { menu: 'Comfort Care Orders', title: 'Comfort Care Orders', accent: 'olive', icon: <Link2 size={13} />, body: <EpicLink external onClick={() => onOpen('Orders', 'Active')}>Link to Comfort Care Order Set</EpicLink> },
      { menu: 'Symptom Mgmt Meds', title: 'Symptom Management Medications', accent: 'purple', icon: <Pill size={13} />, body: table(['Medication', 'Sig', 'Indication'], chart.medications.filter((med) => med.kind === 'prn' && med.status === 'active').map((med) => [<strong>{med.display}</strong>, sig(med), med.indication])) },
      { menu: 'Family Support', title: 'Family / Caregiver Support', accent: 'blue', icon: <UserRound size={13} />, editable: true, body: <Fields items={patient.demographics.emergencyContacts.map((item) => [item.relationship, `${item.name} · ${item.phone}`] as [string, string])} /> },
    ] },
  ];
}

const builders: Record<string, (props: ViewProps) => NavGroup[]> = { Admission: admissionGroups, Transfer: transferGroups, Discharge: dischargeGroups, 'Inpatient Hospice': hospiceGroups };

// Navigator: left menu of sections (grouped under small headings) and the sections stacked on the right
export function Navigators(props: ViewProps) {
  const { subtab } = props;
  const groups = (builders[subtab] ?? admissionGroups)(props);
  // Screenshot build: Discharge opens at Med Rec Review
  const [current, setCurrent] = useState<string | null>(subtab === 'Discharge' ? 'Med Rec Review' : null);
  const idOf = (item: NavItem) => `nav-${subtab}-${item.menu}`.replace(/[^\w-]/g, '-');
  // Only the sections pane scrolls (scrollIntoView would scroll the page and its sub-tab bar too)
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const pane = content.current, section = document.getElementById(idOf({ menu: 'Med Rec Review' } as NavItem));
    if (subtab !== 'Discharge' || !pane || !section) return;
    pane.scrollTop += section.getBoundingClientRect().top - pane.getBoundingClientRect().top - parseFloat(getComputedStyle(pane).paddingTop);
  }, [subtab]);
  const jump = (item: NavItem) => { setCurrent(item.menu); document.getElementById(idOf(item))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const selected = current ?? groups[0]?.items[0]?.menu;
  return <div className="navigator-page">
    <EpicToolbar><ToolButton icon={<Printer size={13} />} label="Letter" /><ToolButton icon={<Printer size={13} />} label="Print AHS" /><span className="toolbar-spacer" /><button className="icon-button" aria-label="Help"><CircleHelp size={14} /></button></EpicToolbar>
    <div className="navigator-layout">
      <nav className="navigator-menu" aria-label={`${subtab} sections`}>
        {groups.map((group, index) => <div key={group.heading ?? index}>
          {group.heading && <p className="navigator-heading">{group.heading}</p>}
          {group.items.map((item) => <button key={item.menu} className={item.menu === selected ? 'nav-menu-item nav-current' : 'nav-menu-item'} onClick={() => jump(item)} title={item.title}>{item.menu}</button>)}
        </div>)}
      </nav>
      <div className="navigator-content" ref={content}>
        {groups.flatMap((group) => group.items).map((item) => <EpicSection key={item.menu} id={idOf(item)} title={item.title} accent={item.accent} icon={item.icon} editable={item.editable} refresh={item.refresh} collapsible={item.collapsible}>{item.body}</EpicSection>)}
      </div>
    </div>
  </div>;
}
