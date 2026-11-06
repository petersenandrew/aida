import { Activity, ArrowLeft, Binoculars, CheckCircle2, ChevronsDown, ChevronsUp, CircleAlert, Clock, Droplets, FileText, Printer, RefreshCw, Search, Table2, Wrench, ZoomIn, ZoomOut } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { administrationLabel, byNewest, chartNow, flagOf, formatValue, groupBy, labs, latestByCode, nameOf, sig, vitals, withinHours, type ViewProps } from '../chartData';
import { formatDay, formatMonthDay, formatShort, formatTime } from '../format';
import { IoReport, type IoMode } from './IntakeOutput';
import { MedicalHistory, SubstanceHistory, SurgicalHistory } from './History';
import { EpicLink, EpicSection, Fields, TimeGrid, oldestFirst, type GridRow } from './shared';

// The report toolbar Epic shows at the right of Summary's report tabs
function ReportToolbar({ report, onBack }: { report: string; onBack?: () => void }) {
  return <div className="report-toolbar">
    <button className="icon-button" onClick={onBack} disabled={!onBack} aria-label="Back to index"><ArrowLeft size={15} /></button>
    <span className="toolbar-spacer" />
    <button className="icon-button" aria-label="Find in report"><Binoculars size={15} /></button>
    <button className="icon-button" aria-label="Print report"><Printer size={15} /></button>
    <button className="icon-button" aria-label="Zoom out"><ZoomOut size={15} /></button>
    <button className="icon-button" aria-label="Zoom in"><ZoomIn size={15} /></button>
    <label className="report-search"><input value={report} readOnly aria-label="Report" /><Search size={13} /></label>
    <button className="icon-button" aria-label="Report settings"><Wrench size={15} /></button>
    <button className="icon-button refresh-green" aria-label="Refresh report"><RefreshCw size={15} /></button>
  </div>;
}

// Index links that open a report built as a sub-tab or another activity; the rest are not built yet
type IndexLink = [label: string, target?: { subtab?: string; activity?: string; activitySubtab?: string }, timeline?: boolean];
const indexColumns: { title: string; links: IndexLink[] }[][] = [
  [
    { title: 'Vitals and Flowsheet Data', links: [['Comprehensive Flowsheet', { activity: 'Flowsheets' }, true], ['Flowsheet Hyperlinks'], ['Overview', { subtab: 'Overview' }], ['Basic Vitals', { activity: 'Flowsheets', activitySubtab: 'Vitals' }, true], ['Vitals (24hr)', { subtab: 'Flowsheet Overview' }], ['Weights/Ht/BMI', { activity: 'Flowsheets', activitySubtab: 'Vitals' }], ['RN Shift Assessment', { activity: 'Flowsheets', activitySubtab: 'Shift Assessment' }, true], ['LDA Documentation', { activity: 'Flowsheets', activitySubtab: 'LDA' }, true], ['I/O (72hrs)', { subtab: 'Intake/Output' }], ['Respiratory Data', undefined, true], ['SOFA Report']] },
    { title: 'Screenings', links: [['Travel Advisory Screen'], ['Airway Assessment'], ['VTE Screening']] },
    { title: 'Results', links: [['Glucose Monitoring', { activity: 'Results', activitySubtab: 'Labs' }, true], ['Hgb Monitoring', { activity: 'Results', activitySubtab: 'Labs' }, true], ['Infection', undefined, true], ['Labs - Last 72 Hours', { activity: 'Results', activitySubtab: 'Labs' }], ['Labs - Entire Admission', { activity: 'Results', activitySubtab: 'All Results' }, true], ['Microbiology Results', { activity: 'Results', activitySubtab: 'Micro' }], ['Radiology Results', { activity: 'Results', activitySubtab: 'Imaging' }], ['Critical Value Report', undefined, true]] },
  ],
  [
    { title: 'Orders', links: [['Active Orders', { activity: 'Orders', activitySubtab: 'Active' }], ['Signed and Held Orders', { activity: 'Orders', activitySubtab: 'Signed & Held' }], ['Orders Needing Cosign', { activity: 'Orders', activitySubtab: 'Cosign/Second Sign' }], ['Peri-Operative Orders'], ['Orders Needing Second Sign', { activity: 'Orders', activitySubtab: 'Cosign/Second Sign' }]] },
    { title: 'Medications', links: [['Current Meds', { activity: 'MAR', activitySubtab: 'Scheduled' }], ['Given Meds', { subtab: 'Given Medications' }, true], ['Medication History', { activity: 'Chart Review', activitySubtab: 'Meds' }], ['Anti-coagulation Dosing', undefined, true], ['Pain/Sedation Monitoring', { activity: 'Flowsheets', activitySubtab: 'Pain' }, true], ['TPN History'], ['Infusion Summary', { activity: 'MAR', activitySubtab: 'Continuous' }]] },
    { title: 'Kardex', links: [['Adult and Pediatric Kardex', { subtab: 'SBAR Kardex' }], ['Medical & Surgical History Kardex', { subtab: 'Medical/Surgical History' }]] },
  ],
  [
    { title: 'Print', links: [['Facesheet']] },
    { title: 'Additional Reports', links: [['Blood Transfusion Summary'], ['Deficiencies', undefined, true], ['Discharge', { activity: 'Navigators', activitySubtab: 'Discharge' }], ['Code Summary'], ['Nutrition', undefined, true], ['Care Plan & Patient Education', { activity: 'Flowsheets', activitySubtab: 'Education' }], ['To Do List'], ['Patient Calendar'], ['Immunizations'], ['Provider Notification', undefined, true], ['SDOH Summary', { activity: 'History', activitySubtab: 'Socioeconomic' }]] },
    { title: 'Timeline Reports', links: [['Event Log', { subtab: 'Event Log' }], ['IP Code Doc Timeline'], ['IP Sed Doc Timeline']] },
  ],
];

function Checklist({ title, stamp, groups }: { title: string; stamp: string; groups: { label: string; icon: ReactNode; items: string[] }[] }) {
  return <section className="index-card checklist-card">
    <header><h3>{title}</h3><span>{stamp} <ChevronsUp size={13} /></span></header>
    <p className="checklist-meta">Last Updated: {stamp.slice(-4) || '—'}<EpicLink>Refresh</EpicLink></p>
    <h4>Provider <ChevronsUp size={13} /></h4>
    {groups.map((group) => <div key={group.label} className="checklist-group"><p>{group.icon}{group.label} ({group.items.length}) <ChevronsDown size={13} /></p>{group.items.map((item) => <EpicLink key={item} external>{item}</EpicLink>)}</div>)}
  </section>;
}

function Index({ chart, onSubtab, onOpen }: ViewProps) {
  const pended = chart.orders.filter((order) => order.status === 'pended');
  const done = chart.tasks.filter((task) => task.completed).map((task) => task.label);
  const open = chart.tasks.filter((task) => !task.completed).map((task) => task.label);
  const follow = ([, target]: IndexLink) => () => {
    if (target?.subtab) onSubtab(target.subtab);
    else if (target?.activity) onOpen(target.activity, target.activitySubtab);
  };
  return <div className="summary-index">
    <EpicSection title="Provider to Provider Communication" accent="slate" right={<EpicLink>Comment</EpicLink>} />
    <EpicSection title="Chart Check" accent="orange" right={<EpicLink>Comment</EpicLink>}>{null}</EpicSection>
    <EpicSection title="Potentially Expiring Orders (Please modify the order in Manage Orders if you want the order to continue)" accent="slate" right={<EpicLink>Comment</EpicLink>}><p className="index-sub">(From admission, onward)</p><p>None</p></EpicSection>
    <EpicSection title="Pended/Saved Orders" accent="green">{pended.length ? <ul className="epic-plain-list">{pended.map((order) => <li key={order.id}>{order.display}</li>)}</ul> : <p>None</p>}</EpicSection>
    <div className="index-grid">
      <Checklist title="Admission Checklist" stamp="" groups={[{ label: 'Completed', icon: <CheckCircle2 size={14} className="icon-ok" />, items: [] }]} />
      <Checklist title="Daily Checklist" stamp="" groups={[{ label: 'Overdue', icon: <CircleAlert size={14} className="icon-bad" />, items: [] }, { label: 'Completed', icon: <CheckCircle2 size={14} className="icon-ok" />, items: [] }]} />
      <Checklist title="Discharge Checklist" stamp="" groups={[{ label: 'Not Completed', icon: <Clock size={14} />, items: open }, { label: 'Completed', icon: <CheckCircle2 size={14} className="icon-ok" />, items: done }]} />
    </div>
    <p className="index-hint">Click on any report to launch it, then click the back arrow at upper left to return to this index.</p>
    <div className="index-grid">{indexColumns.map((column, index) => <div key={index} className="index-column">{column.map((card) => <section key={card.title} className="index-card">
      <h3>{card.title}</h3>
      {card.links.map((link) => <EpicLink key={link[0]} external={link[2]} onClick={link[1] ? follow(link) : undefined}>{link[0]}{link[2] ? ' (Timeline)' : ''}</EpicLink>)}
    </section>)}</div>)}</div>
  </div>;
}

function Overview({ chart, practitioners }: ViewProps) {
  const now = chartNow(chart);
  const latestVitals = latestByCode(vitals(chart));
  const io24 = chart.intakeOutput.filter((item) => withinHours(item.recordedAt, now, 24));
  const total = (direction: string) => io24.filter((item) => item.direction === direction).reduce((sum, item) => sum + item.volumeMl, 0);
  const principal = chart.conditions.find((item) => item.principal);
  const age = new Date(now).getFullYear() - new Date(chart.patient.birthDate).getFullYear();
  return <div className="overview-board">
    <div className="overview-column">
      <EpicSection title="Patient Summary" accent="teal" icon={<Table2 size={14} />} right={<EpicLink>Show Details</EpicLink>}><Fields items={[['Patient Summary', `${age} year old with ${principal?.display ?? chart.encounter?.reason ?? '—'}`]]} /></EpicSection>
      <EpicSection title="Hospital Problems" accent="purple" right={<EpicLink>Comment</EpicLink>}>
        {chart.conditions.filter((item) => item.status === 'active').map((item) => <p key={item.id} className="overview-problem">{item.principal && <span className="principal-tag">Principal</span>}<strong>{item.display}</strong><small>{item.code} · noted {formatDay(item.notedAt)}</small></p>)}
      </EpicSection>
      <EpicSection title="Vitals" accent="blue" icon={<Activity size={14} />} right={<EpicLink>Report</EpicLink>}><EpicLink>View Graph</EpicLink>
        {latestVitals.length === 0 ? <p>None</p> : <table className="compact-table"><tbody>{latestVitals.map((item) => <tr key={item.id} className={flagOf(item) ? 'cell-abnormal' : undefined}><th>{item.code.display}</th><td>{formatValue(item)} {item.unit}</td><td>{formatShort(item.effectiveAt)}</td></tr>)}</tbody></table>}
      </EpicSection>
      <EpicSection title="I/O" accent="gold" icon={<Table2 size={14} />} right={<EpicLink external>Timeline</EpicLink>}><EpicLink>View Graph</EpicLink>{io24.length === 0 ? <p>None</p> : <Fields items={[['Intake (24h)', `${total('intake')} mL`], ['Output (24h)', `${total('output')} mL`], ['Net', `${total('intake') - total('output')} mL`]]} />}</EpicSection>
      <EpicSection title="Lines, Drains, and Airways" accent="olive"><EpicLink>Switch View</EpicLink>
        {chart.ldas.filter((item) => !item.removedAt).map((item) => <p key={item.id} className="overview-lda"><Droplets size={13} />{item.type} {item.site}</p>)}
      </EpicSection>
    </div>
    <div className="overview-column">
      <EpicSection title="Allergies" accent="red">{chart.patient.allergies.length ? chart.patient.allergies.map((item) => <p key={item}><strong>{item}</strong></p>) : <p>No Known Allergies</p>}</EpicSection>
      <EpicSection title="Code Status & Isolation" accent="orange"><Fields items={[['Code Status', chart.patient.codeStatus], ['Isolation', chart.patient.profile.isolation], ['Advance Directive', chart.patient.demographics.advanceDirective]]} /></EpicSection>
      <EpicSection title="Active Medications" accent="teal">{chart.medications.filter((med) => med.kind !== 'home' && med.status === 'active').map((med) => <p key={med.id}><strong>{med.display}</strong><small> {sig(med)}</small></p>)}</EpicSection>
    </div>
    <div className="overview-column">
      <EpicSection title="Recent Labs" accent="purple">{latestByCode(labs(chart).filter((item) => withinHours(item.effectiveAt, now, 72))).map((item) => <p key={item.id} className={flagOf(item) ? 'text-abnormal' : undefined}>{item.code.display}: {formatValue(item)} {item.unit} {flagOf(item)}</p>)}</EpicSection>
      <EpicSection title="Treatment Team" accent="slate">{chart.assignments.filter((item) => !item.endedAt).map((item) => <p key={item.id}>{nameOf(practitioners, item.practitionerId)}</p>)}</EpicSection>
    </div>
  </div>;
}

// SBAR handoff report: Situation, Background, Assessment, Recommendation
function SbarKardex({ chart, practitioners }: ViewProps) {
  const now = chartNow(chart);
  const active = (category: string) => chart.orders.filter((order) => order.category === category && order.status === 'active');
  const latestAssess = groupBy(chart.assessments, (item) => item.group).map(([group, items]) => [group, items[0].finding] as [string, string]);
  return <div className="epic-stack">
    <EpicSection title="Situation" accent="blue"><Fields items={[['Admitted', chart.encounter ? formatShort(chart.encounter.startedAt) : '—'], ['Reason for Admission', chart.encounter?.reason ?? ''], ['Principal Problem', chart.conditions.find((item) => item.principal)?.display ?? ''], ['Attending', nameOf(practitioners, chart.patient.profile.attendingId)], ['Code Status', chart.patient.codeStatus], ['Isolation', chart.patient.profile.isolation], ['Allergies', chart.patient.allergies.join(', ') || 'NKA'], ['Expected Discharge', chart.patient.profile.expectedDischarge]]} /></EpicSection>
    <EpicSection title="Background" accent="purple"><MedicalHistory chart={chart} /><Fields items={[['Language', chart.patient.profile.language], ['Interpreter Needed', chart.patient.demographics.interpreterNeeded ? 'Yes' : 'No'], ['Legal Guardian', chart.patient.profile.legalGuardian]]} /></EpicSection>
    <EpicSection title="Assessment" accent="green">
      <h4 className="epic-subhead">Last Vitals</h4><Fields items={latestByCode(vitals(chart)).map((item) => [item.code.display, `${formatValue(item)} ${item.unit}`])} />
      <h4 className="epic-subhead">Last Assessment</h4><Fields items={latestAssess} />
      <h4 className="epic-subhead">Lines, Drains, Airways</h4><Fields items={chart.ldas.filter((item) => !item.removedAt).map((item) => [item.type, `${item.site} · day ${Math.floor((now - new Date(item.placedAt).getTime()) / 86_400_000) + 1}`])} />
      <h4 className="epic-subhead">Diet / Activity / Nursing</h4><Fields items={[['Diet', active('Diet').map((order) => order.display).join('; ')], ['Activity', active('Activity').map((order) => order.display).join('; ')], ['Nursing', active('Nursing').map((order) => order.display).join('; ')]]} />
    </EpicSection>
    <EpicSection title="Recommendation" accent="orange">
      <h4 className="epic-subhead">Due Medications</h4><Fields items={chart.administrations.filter((item) => item.status === 'due').slice(0, 6).map((item) => [formatShort(item.scheduledAt), `${chart.medications.find((med) => med.id === item.medicationId)?.display ?? ''} ${item.dose}`])} />
      <h4 className="epic-subhead">Pending Tasks</h4><Fields items={chart.tasks.filter((task) => !task.completed).map((task) => ['To do', task.label])} />
    </EpicSection>
  </div>;
}

function MedSurgHistory({ chart }: ViewProps) {
  return <div className="epic-stack">
    <EpicSection title="Medical History" accent="magenta" editable><MedicalHistory chart={chart} /></EpicSection>
    <EpicSection title="Surgical History" accent="magenta" editable><SurgicalHistory chart={chart} /></EpicSection>
    <EpicSection title="Social History" accent="magenta" editable><SubstanceHistory chart={chart} /></EpicSection>
  </div>;
}

// Flowsheet Overview: oldest to newest left to right, row labels on the right, section bands colored
function FlowsheetOverview({ chart }: ViewProps) {
  const now = chartNow(chart);
  const recent = vitals(chart).filter((item) => withinHours(item.effectiveAt, now, 24));
  const continuous = chart.medications.filter((med) => med.kind === 'continuous');
  const infusionEvents = chart.administrations.filter((item) => continuous.some((med) => med.id === item.medicationId) && withinHours(item.scheduledAt, now, 24));
  const stamps = oldestFirst([...recent.map((item) => item.effectiveAt), ...infusionEvents.map((item) => item.scheduledAt)]);
  const vitalRow = (code: string, label: string, detail?: string): GridRow => ({ key: code, label, detail, cells: Object.fromEntries(recent.filter((item) => item.code.code === code).map((item) => [item.effectiveAt, { text: formatValue(item), flag: flagOf(item) }])) });
  const bp: GridRow = { key: 'bp', label: 'BP (cuff)', detail: 'mmHg', cells: Object.fromEntries(recent.filter((item) => item.code.code === 'systolic-bp').map((item) => {
    const dia = recent.find((other) => other.code.code === 'diastolic-bp' && other.effectiveAt === item.effectiveAt);
    return [item.effectiveAt, { text: `${item.value}/${dia?.value ?? ''}`, flag: flagOf(item) }];
  })) };
  const hours = stamps.length ? Math.round((new Date(stamps.at(-1)!).getTime() - new Date(stamps[0]).getTime()) / 3_600_000) : 0;
  return <div className="flowsheet-overview">
    <TimeGrid labelsRight keepEmpty rowHeader="" columns={stamps.map((stamp) => ({ key: stamp, label: <><span>{formatMonthDay(stamp)}</span><strong>{formatTime(stamp)}</strong></> }))} sections={[
      { title: 'Vitals', rows: [vitalRow('temperature', 'Temp', '°F'), vitalRow('heart-rate', 'Heart Rate'), { key: 'rhythm', label: 'Rhythm', cells: {} }, vitalRow('resp-rate', 'Resp rate'), bp, { key: 'gcs', label: 'GCS', cells: {} }] },
      { title: 'Pain Score', rows: [vitalRow('pain', '0-10 Score')] },
      { title: 'Infusions', rows: continuous.map((med) => ({ key: med.id, label: med.display, detail: med.dose, cells: Object.fromEntries(infusionEvents.filter((item) => item.medicationId === med.id).map((item) => [item.scheduledAt, { text: item.dose, title: administrationLabel[item.status] }])) })) },
      { title: 'Oxygenation', rows: [vitalRow('oxygen-sat', 'SpO2', '%'), vitalRow('o2-flow', 'O2 Flow Rate', 'L/min'), { key: 'device', label: 'O2 Device', cells: Object.fromEntries(chart.assessments.filter((item) => item.group === 'O2 Device' && withinHours(item.recordedAt, now, 24)).map((item) => [item.recordedAt, { text: item.finding }])) }] },
    ]} />
    <p className="viewing-bar">Viewing ~{hours} hr</p>
  </div>;
}

const eventFilters = ['All', 'Vitals', 'Medications', 'Notes', 'Orders', 'Results', 'LDAs'] as const;
function EventLog({ chart, practitioners }: ViewProps) {
  const [filter, setFilter] = useState<typeof eventFilters[number]>('All');
  const now = chartNow(chart);
  const events: { at: string; kind: typeof eventFilters[number]; text: ReactNode; by: string | null }[] = [
    ...chart.notes.map((note) => ({ at: note.createdAt, kind: 'Notes' as const, text: <><strong>{note.type}</strong> {note.service}</>, by: note.authorId })),
    ...chart.administrations.filter((item) => item.administeredAt).map((item) => ({ at: item.administeredAt!, kind: 'Medications' as const, text: <><strong>{chart.medications.find((med) => med.id === item.medicationId)?.display}</strong> {item.dose} — {administrationLabel[item.status]}</>, by: item.performerId })),
    ...chart.orders.map((order) => ({ at: order.orderedAt, kind: 'Orders' as const, text: <><strong>{order.display}</strong> ordered</>, by: order.orderedById })),
    ...chart.reports.map((report) => ({ at: report.performedAt, kind: 'Results' as const, text: <><strong>{report.display}</strong> resulted</>, by: report.orderedById })),
    ...chart.ldas.map((lda) => ({ at: lda.placedAt, kind: 'LDAs' as const, text: <><strong>{lda.type}</strong> placed — {lda.site}</>, by: null })),
    ...groupBy(vitals(chart), (item) => item.effectiveAt).map(([at, items]) => ({ at, kind: 'Vitals' as const, text: <>Vitals filed ({items.length} values)</>, by: items[0].performerId })),
  ].filter((event) => (filter === 'All' || event.kind === filter) && new Date(event.at).getTime() <= now).sort(byNewest((event) => event.at));
  return <>
    <div className="filter-chips">{eventFilters.map((item) => <button key={item} className={item === filter ? 'chip-selected' : undefined} aria-pressed={item === filter} onClick={() => setFilter(item)}>{item}</button>)}</div>
    <table className="flat-table event-table"><thead><tr><th>TIME</th><th>TYPE</th><th>EVENT</th><th>USER</th></tr></thead>
      <tbody>{groupBy(events, (event) => formatDay(event.at)).map(([day, items]) => [<tr key={day} className="record-group"><th colSpan={4}>{day}</th></tr>, ...items.map((event, index) => <tr key={`${day}-${index}`}><td>{formatTime(event.at)}</td><td>{event.kind}</td><td>{event.text}</td><td>{nameOf(practitioners, event.by)}</td></tr>)])}</tbody>
    </table>
  </>;
}

function GivenMedications({ chart, practitioners }: ViewProps) {
  const given = chart.administrations.filter((item) => item.administeredAt && item.status !== 'due').sort(byNewest((item) => item.administeredAt!));
  return <table className="flat-table"><thead><tr><th>TIME</th><th>MEDICATION</th><th>DOSE</th><th>ROUTE</th><th>ACTION</th><th>GIVEN BY</th></tr></thead>
    <tbody>{groupBy(given, (item) => formatDay(item.administeredAt!)).map(([day, items]) => [<tr key={day} className="record-group"><th colSpan={6}>{day}</th></tr>, ...items.map((item) => { const med = chart.medications.find((entry) => entry.id === item.medicationId); return <tr key={item.id}><td>{formatTime(item.administeredAt!)}</td><td><strong>{med?.display}</strong></td><td>{item.dose}</td><td>{med?.route}</td><td>{administrationLabel[item.status]}</td><td>{nameOf(practitioners, item.performerId)}</td></tr>; })])}</tbody>
  </table>;
}

export function Summary(props: ViewProps) {
  const { subtab, onSubtab, chart } = props;
  const [ioMode, setIoMode] = useState<IoMode>('Table');
  const views: Record<string, ReactNode> = {
    Index: <Index {...props} />,
    Overview: <Overview {...props} />,
    'SBAR Kardex': <SbarKardex {...props} />,
    'Medical/Surgical History': <MedSurgHistory {...props} />,
    'Flowsheet Overview': <FlowsheetOverview {...props} />,
    'Event Log': <EventLog {...props} />,
    'Intake/Output': <IoReport chart={chart} mode={ioMode} onMode={setIoMode} />,
    'Given Medications': <GivenMedications {...props} />,
  };
  return <div className="summary-page">
    <ReportToolbar report={subtab} onBack={subtab === 'Index' ? undefined : () => onSubtab('Index')} />
    {views[subtab] ?? <p className="muted-text"><FileText size={14} /> Report not available.</p>}
  </div>;
}
