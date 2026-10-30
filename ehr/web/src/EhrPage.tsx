import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Patient, PatientChart, Practitioner, Task } from '@app/contracts';
import { Badge, EmptyState, InfoField, Metric, MetricRow, Panel, TabbedPanel, Toast } from '@app/ui';
import { ActivityPage, ActivitySubTabs, ActivityTabButton, SubtabSummary, TabStrip, WindowPicker } from './activityChrome';
import { activitySubTabs, allActivities, defaultActivities, defaultCompareActivities, type Activity, type ActivityTabDragPayload, type ActivityTabLocation } from './activityTabs';
import { SidebarFrame } from './SidebarFrame';
import { getSubtabRecords } from './subtabData';
import { formatDate } from './format';

const patientName = (patient: Patient) => `${patient.name.family}, ${patient.name.given}`;
const ehrFetchHeaders = () => {
  const token = import.meta.env.VITE_EHR_API_TOKEN as string | undefined;
  const headers: Record<string, string> = {};
  if (token) headers['x-ehr-api-token'] = token;
  return headers;
};
const fetchJson = async <T,>(url: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(url, init);
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`${response.status} ${response.statusText}${detail ? `: ${detail}` : ''}`);
  }
  return response.json() as Promise<T>;
};
type ComparePaneState = { activities: Activity[]; active: Activity | null; activeSubtabs: Partial<Record<Activity, string>>; open: boolean; width: number };
type StoryboardState = { open: boolean };
export function EhrPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedId, setSelectedId] = useState('pt-001');
  const [openPatientIds, setOpenPatientIds] = useState<string[]>([]);
  const [chart, setChart] = useState<PatientChart | null>(null);
  const [practitioners, setPractitioners] = useState<Map<string, string>>(new Map());
  const [activity, setActivity] = useState<Activity>('Summary');
  const [activities, setActivities] = useState<Activity[]>(defaultActivities);
  const [compareByPatient, setCompareByPatient] = useState<Record<string, ComparePaneState>>({});
  const [storyboardByPatient, setStoryboardByPatient] = useState<Record<string, StoryboardState>>({});
  const [draggedTab, setDraggedTab] = useState<Activity | null>(null);
  const [draggedCompareTab, setDraggedCompareTab] = useState<Activity | null>(null);
  const dragHandled = useRef(false);
  const [showCompare, setShowCompare] = useState(false);
  const [showPatientList, setShowPatientList] = useState(true);
  const [notice, setNotice] = useState('');
  const [showPatientPicker, setShowPatientPicker] = useState(false);
  const [pickerLocation, setPickerLocation] = useState<ActivityTabLocation | null>(null);

  useEffect(() => { document.title = 'Hyperspace - Production - Inpatient Nursing - Alex Rivera, RN'; }, []);
  useEffect(() => {
    void fetchJson<Practitioner[]>('/api/ehr/practitioners', { headers: ehrFetchHeaders() })
      .then((items) => setPractitioners(new Map(items.map((item) => [item.id, item.name]))))
      .catch((error: Error) => setNotice(`Unable to load practitioners: ${error.message}`));
    void fetchJson<Patient[]>('/api/ehr/patients', { headers: ehrFetchHeaders() })
      .then(setPatients)
      .catch((error: Error) => setNotice(`Unable to load patients: ${error.message}`));
  }, []);
  useEffect(() => {
    void fetchJson<PatientChart>(`/api/ehr/patients/${selectedId}`, { headers: ehrFetchHeaders() })
      .then(setChart)
      .catch((error: Error) => setNotice(`Unable to load chart: ${error.message}`));
  }, [selectedId]);
  const compare = compareByPatient[selectedId] ?? { activities: defaultCompareActivities, active: defaultCompareActivities[0] ?? null, activeSubtabs: {}, open: false, width: 440 };
  const storyboard = storyboardByPatient[selectedId] ?? { open: true };
  const toggleTask = async (task: Task) => {
    const response = await fetch(`/api/ehr/patients/${selectedId}/tasks/${task.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', ...ehrFetchHeaders() }, body: JSON.stringify({ completed: !task.completed }) });
    if (response.ok) {
      const updated = await response.json() as Task;
      setChart((current) => current ? { ...current, tasks: current.tasks.map((item) => item.id === updated.id ? updated : item) } : current);
    }
  };
  const moveTab = (target: Activity) => {
    if (!draggedTab || draggedTab === target) return;
    dragHandled.current = true;
    const next = [...activities];
    next.splice(next.indexOf(draggedTab), 1);
    next.splice(next.indexOf(target), 0, draggedTab);
    setActivities(next);
    setDraggedTab(null);
  };
  const updateCompare = (change: Partial<ComparePaneState>) => {
    const current = compareByPatient[selectedId] ?? { activities: defaultCompareActivities, active: defaultCompareActivities[0] ?? null, activeSubtabs: {}, open: false, width: 440 };
    setCompareByPatient((all) => ({ ...all, [selectedId]: { ...current, ...change } }));
  };
  const pinTab = (tab: Activity, subtab?: string) => {
    setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, activities: compare.activities.includes(tab) ? compare.activities : [...compare.activities, tab], active: tab, activeSubtabs: subtab ? { ...compare.activeSubtabs, [tab]: subtab } : compare.activeSubtabs, open: true } }));
    setShowCompare(true);
  };
  const addCenterTab = (tab: Activity) => {
    setActivities((current) => current.includes(tab) ? current : [...current, tab]);
    setActivity(tab);
    setPickerLocation(null);
  };
  const addCompareTab = (tab: Activity) => {
    setShowCompare(true);
    setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, activities: compare.activities.includes(tab) ? compare.activities : [...compare.activities, tab], active: tab, open: true } }));
    setPickerLocation(null);
  };
  const removeCenterTab = (tab: Activity) => {
    const next = activities.filter((item) => item !== tab);
    setActivities(next);
    if (activity === tab) setActivity(next[0] ?? 'Summary');
  };
  const readActivityDrag = (event: React.DragEvent<HTMLElement>): ActivityTabDragPayload | null => {
    const value = event.dataTransfer.getData('text/ehr-tab');
    if (!value) return null;
    try {
      const payload = JSON.parse(value) as Partial<ActivityTabDragPayload>;
      if (typeof payload.tab === 'string' && (payload.source === 'center' || payload.source === 'compare')) return payload as ActivityTabDragPayload;
    } catch {
      return null;
    }
    return null;
  };
  const dropTabInCompare = <T extends HTMLElement>(event: React.DragEvent<T>, target?: Activity) => {
    event.preventDefault();
    const subtabPayload = event.dataTransfer.getData('text/ehr-subtab');
    if (subtabPayload) {
      const payload = JSON.parse(subtabPayload) as { activity: Activity; tab: string };
      pinTab(payload.activity, payload.tab);
      setDraggedTab(null);
      return;
    }
    const payload = readActivityDrag(event);
    if (payload?.source === 'center') {
      dragHandled.current = true;
      pinTab(payload.tab);
      setDraggedTab(null);
      return;
    }
    if (payload?.source === 'compare' && target) {
      moveCompareTab(target);
      return;
    }
    if (draggedTab) {
      dragHandled.current = true;
      pinTab(draggedTab);
    }
    setDraggedTab(null);
  };
  const dropTabInCenter = (event: React.DragEvent<HTMLElement>, target?: Activity) => {
    event.preventDefault();
    event.stopPropagation();
    const payload = readActivityDrag(event);
    if (payload?.source === 'compare') {
      if (!activities.includes(payload.tab)) {
        const next = [...activities];
        const targetIndex = target ? next.indexOf(target) : next.length;
        next.splice(targetIndex < 0 ? next.length : targetIndex, 0, payload.tab);
        setActivities(next);
      }
      setActivity(payload.tab);
      setDraggedCompareTab(null);
      dragHandled.current = true;
      return;
    }
    if (target) moveTab(target);
  };
  const removeCompareTab = (tab: Activity) => {
    const next = compare.activities.filter((item) => item !== tab);
    setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, activities: next, active: compare.active === tab ? next[0] ?? null : compare.active } }));
    if (compare.active === tab && next.length === 0) setPickerLocation(null);
  };
  const moveCompareTab = (target: Activity) => {
    if (!draggedCompareTab || draggedCompareTab === target) return;
    dragHandled.current = true;
    const tabs: Activity[] = compare.activities;
    const next = [...tabs];
    next.splice(next.indexOf(draggedCompareTab), 1);
    next.splice(next.indexOf(target), 0, draggedCompareTab);
    setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, activities: next } }));
    setDraggedCompareTab(null);
  };
  const openChart = (id: string) => {
    setSelectedId(id);
    setShowPatientList(false);
    setShowPatientPicker(false);
    setOpenPatientIds((current) => current.includes(id) ? current : [...current, id]);
    setShowCompare(compareByPatient[id]?.open ?? false);
  };
  const closePatient = (id: string) => {
    setOpenPatientIds((current) => current.filter((patientId) => patientId !== id));
    if (id === selectedId) {
      const remaining = openPatientIds.filter((patientId) => patientId !== id);
      if (remaining.length > 0) openChart(remaining[remaining.length - 1]);
      else setShowPatientList(true);
    }
  };
  const announce = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 2200);
  };
  const resizeCompare = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = compare.width;
    const move = (moveEvent: PointerEvent) => setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, width: Math.min(760, Math.max(180, startWidth + startX - moveEvent.clientX)) } }));
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  };

  return <div className="hyperspace">
    <nav className="global-toolbar"><button className="epic-button" onClick={() => announce('Epic menu opened')}>Epic ▾</button><label className="chart-search">⌕ <input placeholder="Chart Search" onChange={(event) => event.target.value && announce(`Searching for ${event.target.value}`)} /></label><button onClick={() => announce('Schedule is not seeded yet')}>Schedule</button><button onClick={() => announce('In Basket opened')}>In Basket <Badge>3</Badge></button><button onClick={() => announce('Patient lookup is ready')}>Patient Lookup</button><span className="toolbar-spacer" /><button onClick={() => announce('3 notifications')}>🔔 Notifications</button><button onClick={() => announce('Demo logout is disabled')}>Log Out</button></nav>
    <div className="workspace-tabs"><button className={showPatientList ? 'icon-tab list-tab selected-workspace' : 'icon-tab list-tab'} onClick={() => setShowPatientList(true)} aria-label="Patient Lists" title="Patient Lists">☰</button>{openPatientIds.map((id) => { const patient = patients.find((item) => item.id === id); return patient ? <button key={id} className={id === selectedId && !showPatientList ? 'patient-tab selected-workspace' : 'patient-tab'} onClick={() => openChart(id)}>{patientName(patient)} <span className="workspace-tab-close" onClick={(event) => { event.stopPropagation(); closePatient(id); }}>×</span></button> : null; })}<button className="add-tab" onClick={() => setShowPatientPicker(true)} aria-label="Open another patient chart">＋</button>{chart && !showPatientList && <button className="icon-tab sidebar-launch" onClick={() => addCompareTab('Sidebar')} aria-label="Open sidebar" title="Sidebar"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 4C7 7.4 8.6 9 12 9.5C8.6 10 7 11.6 6.5 15C6 11.6 4.4 10 1 9.5C4.4 9 6 7.4 6.5 4Z" fill="currentColor" /><path d="M13 1C13.2 2.3 13.7 2.8 15 3C13.7 3.2 13.2 3.7 13 5C12.8 3.7 12.3 3.2 11 3C12.3 2.8 12.8 2.3 13 1Z" fill="currentColor" /></svg></button>}</div>
    {notice && <Toast message={notice} />}
    {showPatientPicker && <PatientPicker patients={patients} selectedId={selectedId} onSelect={openChart} onClose={() => setShowPatientPicker(false)} />}
    <main className="workspace">{showPatientList ? <PatientList patients={patients} selectedId={selectedId} onSelect={openChart} onAction={announce} /> : chart ? <>{storyboard.open ? <Storyboard chart={chart} practitioners={practitioners} /> : <div className="storyboard-placeholder" />}<section className="patient-content">
      <div className="activity-tabs"><TabStrip onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropTabInCenter(event)}>{activities.map((item) => <ActivityTabButton key={item} activity={item} location="center" selected={activity === item} onDragStart={() => { dragHandled.current = false; setDraggedTab(item); }} onDragEnd={() => { setDraggedTab(null); }} onDrop={(event) => dropTabInCenter(event, item)} onSelect={() => setActivity(item)} onContextMenu={(event) => { event.preventDefault(); pinTab(item); }} />)}</TabStrip><button className="tab-add-button" onClick={() => setPickerLocation('center')} aria-label="Add center window">＋</button></div>
      <ChartActivity activity={activity} chart={chart} onToggleTask={toggleTask} practitioners={practitioners} onPin={pinTab} onClose={() => removeCenterTab(activity)} />
    </section>{showCompare && <aside className="compare-pane" style={{ width: compare.width }} onDragOver={(event) => event.preventDefault()} onDrop={dropTabInCompare}><div className="compare-resize-handle" onPointerDown={resizeCompare} role="separator" aria-label="Resize compare pane" /><div className="compare-tabs"><TabStrip>{compare.activities.map((item) => <ActivityTabButton key={item} activity={item} location="compare" selected={compare.active === item} onDragStart={() => { dragHandled.current = false; setDraggedCompareTab(item); }} onDragEnd={() => { setDraggedCompareTab(null); }} onDrop={(event) => dropTabInCompare(event, item)} onSelect={() => setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, active: item } }))} />)}</TabStrip></div><div className="compare-content">{chart && compare.active ? <ChartActivity activity={compare.active} chart={chart} onToggleTask={toggleTask} practitioners={practitioners} onPin={pinTab} onClose={() => removeCompareTab(compare.active as Activity)} initialSubtab={compare.activeSubtabs[compare.active]} compact /> : <EmptyState icon="＋" title="Empty compare pane" detail="Use the plus button to add a tab." />}</div></aside>}</> : null}</main>
    {chart && !showPatientList && <><button className={storyboard.open ? 'storyboard-pull-tab pull-open' : 'storyboard-pull-tab'} onClick={() => setStoryboardByPatient((current) => ({ ...current, [selectedId]: { ...storyboard, open: !storyboard.open } }))} aria-label={storyboard.open ? 'Close patient information sidebar' : 'Open patient information sidebar'}>{storyboard.open ? '‹' : '›'}</button>
    <button className={showCompare ? 'compare-pull-tab pull-open' : 'compare-pull-tab'} style={{ right: showCompare ? compare.width : 0 }} onClick={() => { const open = !showCompare; setShowCompare(open); updateCompare({ open }); }} onDragOver={(event) => event.preventDefault()} onDrop={dropTabInCompare} aria-label={showCompare ? 'Close compare pane' : 'Open compare pane'}>{showCompare ? '›' : '‹'}</button></>}
    {pickerLocation && <WindowPicker location={pickerLocation} activities={pickerLocation === 'center' ? activities : compare.activities} allActivities={allActivities} onAdd={pickerLocation === 'center' ? addCenterTab : addCompareTab} onClose={() => setPickerLocation(null)} />}
  </div>;
}

function PatientPicker({ patients, selectedId, onSelect, onClose }: { patients: Patient[]; selectedId: string; onSelect: (id: string) => void; onClose: () => void }) {
  return <div className="patient-picker-backdrop" role="presentation" onClick={onClose}><section className="patient-picker" role="dialog" aria-modal="true" aria-labelledby="patient-picker-title" onClick={(event) => event.stopPropagation()}><div className="patient-picker-header"><div><h2 id="patient-picker-title">Open patient chart</h2><p>Select a patient to open another workspace tab.</p></div><button onClick={onClose} aria-label="Close patient picker">×</button></div><div className="patient-picker-list">{patients.map((patient) => <button key={patient.id} className={patient.id === selectedId ? 'patient-picker-row current' : 'patient-picker-row'} onClick={() => onSelect(patient.id)}><span className="patient-picker-avatar">{patient.name.given[0]}{patient.name.family[0]}</span><span><strong>{patientName(patient)}</strong><small>{patient.mrn} · {patient.id === 'pt-001' ? '4W-412' : patient.id === 'pt-002' ? '4W-418' : patient.id === 'pt-003' ? '4W-421' : '4W-427'}</small></span><span className="status-dot">● Inpatient</span></button>)}</div></section></div>;
}

function PatientList({ patients, selectedId, onSelect, onAction }: { patients: Patient[]; selectedId: string; onSelect: (id: string) => void; onAction: (message: string) => void }) {
  const [filter, setFilter] = useState('');
  const visiblePatients = patients.filter((patient) => `${patientName(patient)} ${patient.mrn}`.toLowerCase().includes(filter.toLowerCase()));
  return <section className="patient-list"><div className="list-header"><div><h1>Patient Lists</h1><p>My Lists / 4 West · {patients.length} patients</p></div><button className="primary" onClick={() => onAction('Demo patients are seeded from ehr/data/seed')}>＋ Add patient</button></div><div className="list-toolbar"><button className="primary" onClick={() => onAction('Signed in to selected patients')}>Sign In</button><button onClick={() => onAction('Sign in others workflow opened')}>Sign In Others</button><button onClick={() => onAction('Assignment workflow opened')}>Assign</button><button onClick={() => window.print()}>Print</button><span className="toolbar-spacer" /><input placeholder="Filter patients" value={filter} onChange={(event) => setFilter(event.target.value)} /></div><div className="list-columns"><span>ROOM / BED</span><span>PATIENT</span><span>AGE / SEX</span><span>DIAGNOSIS</span><span>STATUS</span></div>{visiblePatients.map((patient) => <button key={patient.id} className={`patient-row ${selectedId === patient.id ? 'row-selected' : ''}`} onDoubleClick={() => onSelect(patient.id)} onClick={() => onSelect(patient.id)}><span>{patient.id.replace('pt-', '4W-')}</span><strong>{patientName(patient)}<small>{patient.mrn}</small></strong><span>{new Date().getFullYear() - new Date(patient.birthDate).getFullYear()} / {patient.sex}</span><span>{patient.id === 'pt-001' ? 'Heart failure' : patient.id === 'pt-002' ? 'Post-operative care' : 'General medicine'}</span><span className="status-dot">● Inpatient</span></button>)}</section>;
}

function Storyboard({ chart, practitioners }: { chart: PatientChart; practitioners: Map<string, string> }) {
  const { patient, encounter, observations, medications } = chart;
  const { profile } = patient;
  const age = new Date().getFullYear() - new Date(patient.birthDate).getFullYear();
  const sexLabel = { F: 'Female', M: 'Male', X: 'Other' }[patient.sex];
  const shortDate = (value: string) => new Date(value).toLocaleDateString();
  const admittedDays = encounter ? Math.floor((Date.now() - new Date(encounter.startedAt).getTime()) / 86_400_000) + 1 : 0;
  const weightKg = observations.find((item) => item.code.code === 'weight')?.value;
  const heightIn = profile.heightCm / 2.54;
  const bmi = weightKg ? weightKg / (profile.heightCm / 100) ** 2 : null;
  // Seed data is static, so "last 36 hours" is measured back from the newest result rather than the wall clock
  const newest = Math.max(...observations.map((item) => new Date(item.effectiveAt).getTime()));
  const newLabs = observations.filter((item) => item.category === 'laboratory' && newest - new Date(item.effectiveAt).getTime() <= 36 * 3_600_000).length;
  const activeMeds = medications.filter((item) => item.status === 'active').length;
  const line = (label: string, value: string) => <p className="story-line">{label}: <strong>{value}</strong></p>;
  return <aside className="storyboard"><div className="storyboard-header"><div className="patient-avatar">{patient.name.given[0]}{patient.name.family[0]}</div></div><h2>{patientName(patient)}</h2><p className="muted">{sexLabel}, {age} y.o., {shortDate(patient.birthDate)}</p><p className="mrn">MRN: {patient.mrn}</p>
    <div className="story-lines">{line('Language', profile.language)}{line('Bed', encounter?.room ?? '—')}{line('Cur Location', profile.location)}{line('Code', patient.codeStatus)}{line('Legal Guardian', profile.legalGuardian)}{line('Primary Cvg', profile.primaryCoverage)}</div>
    <label className="story-search">⌕ <input placeholder="Search (Ctrl+Space)" /></label>
    <div className="story-lines">{line('COVID-19 Vaccine', profile.covidVaccine)}{line('Isolation', profile.isolation)}</div>
    <div className="story-attending"><span className="story-attending-avatar">{(practitioners.get(profile.attendingId) ?? '?').replace('Dr. ', '').split(' ').map((part) => part[0]).join('')}</span><div><strong>{practitioners.get(profile.attendingId)}</strong><span>Attending</span></div></div>
    <div className="story-lines"><p className="story-line alert">Allergies: <strong>{patient.allergies.join(', ')}</strong></p></div>
    <div className="story-lines"><label className="story-heading">ADMITTED: {encounter ? shortDate(encounter.startedAt) : '—'} ({admittedDays} D)</label>{line('Patient Class', encounter?.type ?? '—')}{line('Admit to INPT', encounter ? shortDate(encounter.startedAt) : '—')}<p className="story-line">{profile.expectedDischarge}</p><p className="story-line">GMLOS: {profile.gmlos}</p>{chart.conditions.map((condition) => <p key={condition.id} className="story-line">{condition.display}</p>)}</div>
    <div className="story-lines">{line('Ht', `${profile.heightCm} cm (${Math.floor(heightIn / 12)}' ${Math.round(heightIn % 12)}")`)}{weightKg && line('Last Wt', `${weightKg} kg (${Math.round(weightKg * 2.20462)} lb)`)}{bmi && line('BMI', `${bmi.toFixed(2)} kg/m²`)}</div>
    <div className="story-lines"><label className="story-heading">NEW RESULTS (LAST 36H)</label><p className="story-line">Lab ({newLabs})</p></div>
    <div className="story-lines"><label className="story-heading">ACTIVE MEDS ({activeMeds})</label></div>
    <div className="story-lines"><label className="story-heading">CARE TEAM</label>{chart.assignments.map((assignment) => <p key={assignment.id} className="story-line">{practitioners.get(assignment.practitionerId)}</p>)}</div></aside>;
}

type ActivityProps = { activity: Activity; chart: PatientChart; onToggleTask: (task: Task) => void; practitioners: Map<string, string>; onPin?: (activity: Activity, subtab?: string) => void; initialSubtab?: string; compact?: boolean };

// One activity as a page: toolbar, sub-tabs and content share the page background.
function ChartActivity({ onClose, ...props }: ActivityProps & { onClose: () => void }) {
  const { activity, initialSubtab } = props;
  const [selectedSubtab, setSelectedSubtab] = useState(initialSubtab ?? activitySubTabs[activity]?.[0] ?? '');
  useEffect(() => setSelectedSubtab(initialSubtab ?? activitySubTabs[activity]?.[0] ?? ''), [activity, initialSubtab]);
  return <ActivityPage title={activity} onClose={onClose} subtabs={<ActivitySubTabs activity={activity} selected={selectedSubtab} onChange={setSelectedSubtab} />}>
    <ActivityBody {...props} selectedSubtab={selectedSubtab} setSelectedSubtab={setSelectedSubtab} />
  </ActivityPage>;
}

function ActivityBody({ activity, chart, onToggleTask, practitioners, onPin, compact = false, selectedSubtab, setSelectedSubtab }: ActivityProps & { selectedSubtab: string; setSelectedSubtab: (tab: string) => void }) {
  const reviewNotes = selectedSubtab === 'Encounters' ? chart.notes.slice(0, 1) : selectedSubtab === 'Notes' ? chart.notes : chart.notes;
  const reviewObservations = selectedSubtab === 'All Results' ? chart.observations : chart.observations.filter((observation) => observation.category.toLowerCase().includes(selectedSubtab.toLowerCase()) || observation.code.display.toLowerCase().includes(selectedSubtab.toLowerCase()) || (selectedSubtab === 'EKG' && observation.code.display.toLowerCase().includes('ekg')));
  const visibleObservations = reviewObservations.length > 0 ? reviewObservations : chart.observations;
  const subtabSummary = (detail: string, count: number) => <SubtabSummary tab={selectedSubtab} patientName={patientName(chart.patient)} count={count} detail={detail} />;
  const subtabRecords = getSubtabRecords(chart, selectedSubtab);
  const subtabTable = <table><thead><tr><th>RECORD</th><th>DETAIL</th><th>STATUS</th><th>DATE</th></tr></thead><tbody>{subtabRecords.map((record) => <tr key={record.id}><td><strong>{record.primary}</strong><small>{record.secondary}</small></td><td>{record.detail}</td><td>{record.status}</td><td>{record.date}</td></tr>)}</tbody></table>;
  if (activity === 'Sidebar') return <SidebarFrame patientId={chart.patient.id} />;
  if (activity === 'Summary' || activity === 'Synopsis') return <div className={compact ? 'compact-activity' : 'summary-grid'}><Panel title={activity === 'Synopsis' ? 'Synopsis spotlights' : 'Overview'}><MetricRow><Metric label="Current encounter" value={chart.encounter?.room ?? '—'} /><Metric label="Last result" value={chart.observations[0] ? `${chart.observations[0].value} ${chart.observations[0].unit}` : '—'} /><Metric label="Notes today" value={String(chart.notes.filter((note) => note.createdAt.startsWith('2026-10-21')).length)} /></MetricRow><h3>{activity === 'Synopsis' ? 'Clinical spotlights' : 'Recent events'}</h3>{chart.notes.slice(0, 3).map((note) => <div className="event" key={note.id}><span className="event-time">{formatDate(note.createdAt)}</span><div><strong>{note.type}</strong><p>{note.text}</p><small>{practitioners.get(note.authorId)}</small></div></div>)}</Panel>{!compact && <><Panel title="Active orders"><ul className="clean-list">{chart.medications.map((medication) => <li key={medication.id}><strong>{medication.display}</strong><span>{medication.dose} · {medication.route}</span></li>)}</ul></Panel><Panel title="Discharge checklist"><div className="checklist">{chart.tasks.map((task) => <label key={task.id}><input type="checkbox" checked={task.completed} onChange={() => onToggleTask(task)} />{task.label}<small>{task.completed ? 'Complete' : 'Pending'}</small></label>)}</div></Panel></>}</div>;
  if (activity === 'Chart Review') return <TabbedPanel>{subtabSummary('Longitudinal chart records', subtabRecords.length)}{subtabTable}</TabbedPanel>;
  if (activity === 'Results Review') return <TabbedPanel>{subtabSummary('Results and diagnostic findings', subtabRecords.length)}{subtabTable}</TabbedPanel>;
  if (activity === 'Flowsheets') return <TabbedPanel>{subtabSummary('Flowsheet documentation', subtabRecords.length)}{subtabTable}</TabbedPanel>;
  if (activity === 'MAR') return <TabbedPanel>{subtabSummary('Medication administration records', chart.medications.length)}<table><thead><tr><th>MEDICATION</th><th>DOSE / ROUTE</th><th>07:00</th><th>19:00</th><th>STATUS</th></tr></thead><tbody>{chart.medications.map((medication) => <tr key={medication.id}><td><strong>{medication.display}</strong></td><td>{medication.dose}<small>{medication.route}</small></td><td className="mar-cell">{medication.status === 'active' ? '✓ Given' : 'Held'}</td><td className="mar-cell">Due</td><td>{medication.status}</td></tr>)}</tbody></table></TabbedPanel>;
  if (activity === 'Orders') return <TabbedPanel>{subtabSummary('Orders and medication plans', chart.medications.length)}<div className="two-pane"><ul className="order-list">{chart.medications.map((medication) => <li key={medication.id}><strong>{medication.display}</strong><span>{medication.dose} · {medication.route}</span><em className={medication.status}>{medication.status}</em></li>)}</ul><div className="order-entry"><h3>Order entry</h3><p>Preference lists · SmartSets</p><p>Select an order to review or add a new order.</p><button className="primary">＋ New order</button></div></div></TabbedPanel>;
  if (activity === 'Notes') return <TabbedPanel>{subtabSummary('Clinical documentation', chart.notes.length)}<div className="subtabs"><button className="primary">＋ New Note</button></div><div className="notes-list">{chart.notes.map((note) => <article key={note.id}><div><strong>{note.type}</strong><span>{formatDate(note.createdAt)} · {practitioners.get(note.authorId)}</span></div><p>{note.text}</p><small>SmartText · F2 wildcards · Sign on save</small></article>)}</div></TabbedPanel>;
  if (activity === 'Demographics') return <Panel title="Demographics"><div className="demographics"><InfoField label="Legal name" value={patientName(chart.patient)} /><InfoField label="MRN" value={chart.patient.mrn} /><InfoField label="Date of birth" value={chart.patient.birthDate} /><InfoField label="Sex" value={chart.patient.sex} /><InfoField label="Allergies" value={chart.patient.allergies.join(', ')} /><InfoField label="Code status" value={chart.patient.codeStatus} /><InfoField label="Encounter" value={`${chart.encounter?.type} · ${chart.encounter?.room}`} /><InfoField label="Admit date" value={chart.encounter ? formatDate(chart.encounter.startedAt) : '—'} /></div></Panel>;
  if (activity === 'Navigators') return <TabbedPanel><div className="navigator-layout"><nav className="navigator-toc">{['Admission Navigator', 'Rounding Navigator', 'Transfer Navigator', 'Discharge Navigator'].map((item) => <button className={selectedSubtab === item ? 'selected-nav' : ''} key={item} onClick={() => setSelectedSubtab(item)}>{item}<span>{item === 'Rounding Navigator' ? 'In progress' : 'Open'}</span></button>)}</nav><div className="navigator-content"><h3>{selectedSubtab || 'Admission Navigator'}</h3><p>Complete required sections before signing today’s progress note.</p>{['Vitals and assessment', 'Active problems', 'Medication reconciliation', 'Orders / SmartSets', 'Follow-up plan'].map((item, index) => <label key={item}><input type="checkbox" defaultChecked={index < 2} />{item}<span>{index < 2 ? 'Complete' : 'Required'}</span></label>)}<button className="primary">Continue navigator</button></div></div></TabbedPanel>;
  return <Panel title={activity}><div className="placeholder-activity"><span>▦</span><h2>{activity}</h2><p>No records available for this activity.</p>{onPin && <button onClick={() => onPin(activity)}>Pin to compare</button>}</div></Panel>;
}
