import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Patient, Task } from '@app/shared';
import type { PatientChart } from '../api/repo';
import { ActivityPageHeader, ActivityTabButton, Info, Metric, Panel, SubTabs, SubtabSummary, TabbedPanel, WindowPicker } from './components';
import { activitySubTabs, allActivities, defaultActivities, defaultSidebarActivities, type Activity, type ActivityTabDragPayload, type ActivityTabLocation } from './activityTabs';
import { getSubtabRecords } from './subtabData';
import { SidebarTool } from './SidebarTool';

const formatDate = (value: string) => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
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
type SidebarState = { activities: Activity[]; active: Activity | null; activeSubtabs: Partial<Record<Activity, string>>; open: boolean; width: number };
type StoryboardState = { open: boolean; width: number };
export function EhrPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedId, setSelectedId] = useState('pt-001');
  const [openPatientIds, setOpenPatientIds] = useState<string[]>([]);
  const [chart, setChart] = useState<PatientChart | null>(null);
  const [activity, setActivity] = useState<Activity>('Summary');
  const [activities, setActivities] = useState<Activity[]>(defaultActivities);
  const [sidebarByPatient, setSidebarByPatient] = useState<Record<string, SidebarState>>({});
  const [storyboardByPatient, setStoryboardByPatient] = useState<Record<string, StoryboardState>>({});
  const [draggedTab, setDraggedTab] = useState<Activity | null>(null);
  const [draggedSidebarTab, setDraggedSidebarTab] = useState<Activity | null>(null);
  const dragHandled = useRef(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [showPatientList, setShowPatientList] = useState(true);
  const [notice, setNotice] = useState('');
  const [showPatientPicker, setShowPatientPicker] = useState(false);
  const [pickerLocation, setPickerLocation] = useState<ActivityTabLocation | null>(null);

  useEffect(() => {
    void fetchJson<Patient[]>('/api/ehr/patients', { headers: ehrFetchHeaders() })
      .then(setPatients)
      .catch((error: Error) => setNotice(`Unable to load patients: ${error.message}`));
  }, []);
  useEffect(() => {
    void fetchJson<PatientChart>(`/api/ehr/patients/${selectedId}`, { headers: ehrFetchHeaders() })
      .then(setChart)
      .catch((error: Error) => setNotice(`Unable to load chart: ${error.message}`));
  }, [selectedId]);
  const sidebar = sidebarByPatient[selectedId] ?? { activities: defaultSidebarActivities, active: defaultSidebarActivities[0] ?? null, activeSubtabs: {}, open: false, width: 238 };
  const storyboard = storyboardByPatient[selectedId] ?? { open: true, width: 238 };
  useEffect(() => {
    const hide = () => setStoryboardByPatient((current) => ({ ...current, [selectedId]: { ...storyboard, open: false } }));
    window.addEventListener('ehr:hide-storyboard', hide);
    return () => window.removeEventListener('ehr:hide-storyboard', hide);
  }, [selectedId, storyboard]);
  const practitioners = useMemo(() => new Map([['nurse-a', 'Alex Rivera, RN'], ['nurse-b', 'Jordan Kim, RN'], ['nurse-c', 'Taylor Brooks, RN'], ['dr-lee', 'Dr. Morgan Lee']]), []);
  const toggleTask = async (task: Task) => {
    const response = await fetch(`/api/ehr/patients/${selectedId}/tasks/${task.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', ...ehrFetchHeaders() }, body: JSON.stringify({ completed: !task.completed, practitionerId: 'nurse-a' }) });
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
  const updateSidebar = (change: Partial<SidebarState>) => {
    const current = sidebarByPatient[selectedId] ?? { activities: defaultSidebarActivities, active: defaultSidebarActivities[0] ?? null, activeSubtabs: {}, open: false, width: 238 };
    setSidebarByPatient((all) => ({ ...all, [selectedId]: { ...current, ...change } }));
  };
  const pinTab = (tab: Activity, subtab?: string) => {
    setSidebarByPatient((current) => ({ ...current, [selectedId]: { ...sidebar, activities: sidebar.activities.includes(tab) ? sidebar.activities : [...sidebar.activities, tab], active: tab, activeSubtabs: subtab ? { ...sidebar.activeSubtabs, [tab]: subtab } : sidebar.activeSubtabs, open: true } }));
    setShowSidebar(true);
  };
  const addCenterTab = (tab: Activity) => {
    setActivities((current) => current.includes(tab) ? current : [...current, tab]);
    setActivity(tab);
    setPickerLocation(null);
  };
  const addSidebarTab = (tab: Activity) => {
    setShowSidebar(true);
    setSidebarByPatient((current) => ({ ...current, [selectedId]: { ...sidebar, activities: sidebar.activities.includes(tab) ? sidebar.activities : [...sidebar.activities, tab], active: tab, open: true } }));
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
      if (typeof payload.tab === 'string' && (payload.source === 'center' || payload.source === 'sidebar')) return payload as ActivityTabDragPayload;
    } catch {
      return null;
    }
    return null;
  };
  const dropTabInSidebar = <T extends HTMLElement>(event: React.DragEvent<T>, target?: Activity) => {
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
    if (payload?.source === 'sidebar' && target) {
      moveSidebarTab(target);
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
    if (payload?.source === 'sidebar') {
      if (!activities.includes(payload.tab)) {
        const next = [...activities];
        const targetIndex = target ? next.indexOf(target) : next.length;
        next.splice(targetIndex < 0 ? next.length : targetIndex, 0, payload.tab);
        setActivities(next);
      }
      setActivity(payload.tab);
      setDraggedSidebarTab(null);
      dragHandled.current = true;
      return;
    }
    if (target) moveTab(target);
  };
  const removeSidebarTab = (tab: Activity) => {
    const next = sidebar.activities.filter((item) => item !== tab);
    setSidebarByPatient((current) => ({ ...current, [selectedId]: { ...sidebar, activities: next, active: sidebar.active === tab ? next[0] ?? null : sidebar.active } }));
    if (sidebar.active === tab && next.length === 0) setPickerLocation(null);
  };
  const moveSidebarTab = (target: Activity) => {
    if (!draggedSidebarTab || draggedSidebarTab === target) return;
    dragHandled.current = true;
    const tabs: Activity[] = sidebar.activities;
    const next = [...tabs];
    next.splice(next.indexOf(draggedSidebarTab), 1);
    next.splice(next.indexOf(target), 0, draggedSidebarTab);
    setSidebarByPatient((current) => ({ ...current, [selectedId]: { ...sidebar, activities: next } }));
    setDraggedSidebarTab(null);
  };
  const openChart = (id: string) => {
    setSelectedId(id);
    setShowPatientList(false);
    setShowPatientPicker(false);
    setOpenPatientIds((current) => current.includes(id) ? current : [...current, id]);
    setShowSidebar(sidebarByPatient[id]?.open ?? false);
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
  const resizeSidebar = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = sidebar.width;
    const move = (moveEvent: PointerEvent) => setSidebarByPatient((current) => ({ ...current, [selectedId]: { ...sidebar, width: Math.min(760, Math.max(180, startWidth + startX - moveEvent.clientX)) } }));
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  };
  const resizeStoryboard = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = storyboard.width;
    const move = (moveEvent: PointerEvent) => setStoryboardByPatient((current) => ({ ...current, [selectedId]: { ...storyboard, width: Math.min(380, Math.max(180, startWidth + moveEvent.clientX - startX)) } }));
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  };

  return <div className="hyperspace">
    <header className="title-bar"><strong>Hyperspace</strong><span>Production</span><span>Inpatient Nursing</span><span className="title-user">Alex Rivera, RN</span></header>
    <nav className="global-toolbar"><button className="epic-button" onClick={() => announce('Epic menu opened')}>Epic ▾</button><label className="chart-search">⌕ <input placeholder="Chart Search" onChange={(event) => event.target.value && announce(`Searching for ${event.target.value}`)} /></label><button onClick={() => announce('Schedule is not seeded yet')}>Schedule</button><button className="active-tool" onClick={() => setShowPatientList(true)}>Patient Lists</button><button onClick={() => announce('In Basket opened')}>In Basket <b className="badge">3</b></button><button onClick={() => announce('Patient lookup is ready')}>Patient Lookup</button><span className="toolbar-spacer" /><button onClick={() => announce('3 notifications')}>🔔 Notifications</button><button onClick={() => announce('Demo logout is disabled')}>Log Out</button></nav>
    <div className="workspace-tabs"><button onClick={() => setShowPatientList(true)}>Patient Lists</button>{openPatientIds.map((id) => { const patient = patients.find((item) => item.id === id); return patient ? <button key={id} className={id === selectedId && !showPatientList ? 'selected-workspace' : ''} onClick={() => openChart(id)}>{patientName(patient)} <span className="workspace-tab-close" onClick={(event) => { event.stopPropagation(); closePatient(id); }}>×</span></button> : null; })}<button className="add-tab" onClick={() => setShowPatientPicker(true)} aria-label="Open another patient chart">＋</button></div>
    {notice && <div className="toast" role="status">{notice}</div>}
    {showPatientPicker && <PatientPicker patients={patients} selectedId={selectedId} onSelect={openChart} onClose={() => setShowPatientPicker(false)} />}
    <main className="workspace">{showPatientList ? <PatientList patients={patients} selectedId={selectedId} onSelect={openChart} onAction={announce} /> : chart ? <>{storyboard.open ? <><Storyboard chart={chart} practitioners={practitioners} width={storyboard.width} /><div className="storyboard-resize-handle" onPointerDown={resizeStoryboard} role="separator" aria-label="Resize patient information sidebar" /></> : <div className="storyboard-placeholder" />}<section className="patient-content">
      <div className="activity-tabs"><div className="tab-scroll" onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropTabInCenter(event)}>{activities.map((item) => <ActivityTabButton key={item} activity={item} location="center" selected={activity === item} onDragStart={() => { dragHandled.current = false; setDraggedTab(item); }} onDragEnd={() => { setDraggedTab(null); }} onDrop={(event) => dropTabInCenter(event, item)} onSelect={() => setActivity(item)} onContextMenu={(event) => { event.preventDefault(); pinTab(item); }} />)}</div><button className="tab-add-button" onClick={() => setPickerLocation('center')} aria-label="Add center window">＋</button></div>
      <ActivityPageHeader title={activity} onClose={() => removeCenterTab(activity)} />
      <ChartActivity activity={activity} chart={chart} onToggleTask={toggleTask} practitioners={practitioners} onPin={pinTab} />
    </section>{showSidebar && <aside className="compare-sidebar compare-sidebar-open" style={{ width: sidebar.width }} onDragOver={(event) => event.preventDefault()} onDrop={dropTabInSidebar}><div className="sidebar-resize-handle" onPointerDown={resizeSidebar} role="separator" aria-label="Resize sidebar" /><div className="sidebar-activity-tabs"><div className="tab-scroll">{sidebar.activities.map((item) => <ActivityTabButton key={item} activity={item} location="sidebar" selected={sidebar.active === item} onDragStart={() => { dragHandled.current = false; setDraggedSidebarTab(item); }} onDragEnd={() => { setDraggedSidebarTab(null); }} onDrop={(event) => dropTabInSidebar(event, item)} onSelect={() => setSidebarByPatient((current) => ({ ...current, [selectedId]: { ...sidebar, active: item } }))} />)}</div><button className="tab-add-button" onClick={() => setPickerLocation('sidebar')} aria-label="Add sidebar window">＋</button></div><div className="sidebar-content">{chart && sidebar.active ? <><ActivityPageHeader title={sidebar.active} onClose={() => removeSidebarTab(sidebar.active as Activity)} /><ChartActivity activity={sidebar.active} chart={chart} onToggleTask={toggleTask} practitioners={practitioners} onPin={pinTab} initialSubtab={sidebar.activeSubtabs[sidebar.active]} compact /></> : <div className="empty-state"><span>＋</span><p>Empty sidebar workspace</p><small>Use the plus button to add a tab.</small></div>}</div></aside>}</> : null}</main>
    {chart && !showPatientList && <><button className={`storyboard-pull-tab ${storyboard.open ? 'storyboard-pull-tab-open' : ''}`} style={{ left: storyboard.open ? storyboard.width : 0 }} onClick={() => setStoryboardByPatient((current) => ({ ...current, [selectedId]: { ...storyboard, open: !storyboard.open } }))} aria-label={storyboard.open ? 'Close patient information sidebar' : 'Open patient information sidebar'}>{storyboard.open ? '‹' : '›'}</button>
    <button className={`sidebar-pull-tab ${showSidebar ? 'sidebar-pull-tab-open' : ''}`} style={{ right: showSidebar ? sidebar.width : 0 }} onClick={() => { const open = !showSidebar; setShowSidebar(open); updateSidebar({ open }); }} onDragOver={(event) => event.preventDefault()} onDrop={dropTabInSidebar} aria-label={showSidebar ? 'Close sidebar' : 'Open sidebar'}>{showSidebar ? '›' : '‹'}</button></>}
    {pickerLocation && <WindowPicker location={pickerLocation} activities={pickerLocation === 'center' ? activities : sidebar.activities} allActivities={allActivities} onAdd={pickerLocation === 'center' ? addCenterTab : addSidebarTab} onClose={() => setPickerLocation(null)} />}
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

function Storyboard({ chart, practitioners, width }: { chart: PatientChart; practitioners: Map<string, string>; width: number }) {
  return <aside className="storyboard" style={{ width }}><div className="patient-avatar">{chart.patient.name.given[0]}{chart.patient.name.family[0]}</div><h2>{patientName(chart.patient)}</h2><p className="muted">{chart.patient.sex} · {new Date().getFullYear() - new Date(chart.patient.birthDate).getFullYear()} years</p><p className="mrn">{chart.patient.mrn}</p><div className="story-section"><label>ENCOUNTER</label><strong>{chart.encounter?.type} · {chart.encounter?.room}</strong><span>Admitted {chart.encounter ? formatDate(chart.encounter.startedAt) : '—'}</span></div><div className="story-section alert"><label>ALLERGIES</label><strong>{chart.patient.allergies.join(', ')}</strong></div><div className="story-section"><label>CODE STATUS</label><strong>{chart.patient.codeStatus}</strong></div><div className="story-section"><label>ACTIVE PROBLEMS</label>{chart.conditions.map((condition) => <span key={condition.id}>• {condition.display}</span>)}</div><div className="story-section"><label>CARE TEAM</label>{chart.assignments.map((assignment) => <span key={assignment.id}>{practitioners.get(assignment.practitionerId)}</span>)}</div></aside>;
}

function ChartActivity({ activity, chart, onToggleTask, practitioners, onPin, initialSubtab, compact = false }: { activity: Activity; chart: PatientChart; onToggleTask: (task: Task) => void; practitioners: Map<string, string>; onPin?: (activity: Activity, subtab?: string) => void; initialSubtab?: string; compact?: boolean }) {
  const [selectedSubtab, setSelectedSubtab] = useState(initialSubtab ?? activitySubTabs[activity]?.[0] ?? '');
  useEffect(() => setSelectedSubtab(initialSubtab ?? activitySubTabs[activity]?.[0] ?? ''), [activity, initialSubtab]);
  const subTabs = (tab: Activity) => <SubTabs activity={tab} selected={selectedSubtab} onChange={setSelectedSubtab} />;
  const reviewNotes = selectedSubtab === 'Encounters' ? chart.notes.slice(0, 1) : selectedSubtab === 'Notes' ? chart.notes : chart.notes;
  const reviewObservations = selectedSubtab === 'All Results' ? chart.observations : chart.observations.filter((observation) => observation.category.toLowerCase().includes(selectedSubtab.toLowerCase()) || observation.code.display.toLowerCase().includes(selectedSubtab.toLowerCase()) || (selectedSubtab === 'EKG' && observation.code.display.toLowerCase().includes('ekg')));
  const visibleObservations = reviewObservations.length > 0 ? reviewObservations : chart.observations;
  const subtabSummary = (detail: string, count: number) => <SubtabSummary tab={selectedSubtab} patientName={patientName(chart.patient)} count={count} detail={detail} />;
  const subtabRecords = getSubtabRecords(chart, selectedSubtab);
  const subtabTable = <table><thead><tr><th>RECORD</th><th>DETAIL</th><th>STATUS</th><th>DATE</th></tr></thead><tbody>{subtabRecords.map((record) => <tr key={record.id}><td><strong>{record.primary}</strong><small>{record.secondary}</small></td><td>{record.detail}</td><td>{record.status}</td><td>{record.date}</td></tr>)}</tbody></table>;
  if (activity === 'Sidebar Tool') return <SidebarTool />;
  if (activity === 'Summary' || activity === 'Synopsis') return <div className={compact ? 'compact-activity' : 'summary-grid'}><Panel title={activity === 'Synopsis' ? 'Synopsis spotlights' : 'Overview'}><div className="metric-row"><Metric label="Current encounter" value={chart.encounter?.room ?? '—'} /><Metric label="Last result" value={chart.observations[0] ? `${chart.observations[0].value} ${chart.observations[0].unit}` : '—'} /><Metric label="Notes today" value={String(chart.notes.filter((note) => note.createdAt.startsWith('2026-10-21')).length)} /></div><h3>{activity === 'Synopsis' ? 'Clinical spotlights' : 'Recent events'}</h3>{chart.notes.slice(0, 3).map((note) => <div className="event" key={note.id}><span className="event-time">{formatDate(note.createdAt)}</span><div><strong>{note.type}</strong><p>{note.text}</p><small>{practitioners.get(note.authorId)}</small></div></div>)}</Panel>{!compact && <><Panel title="Active orders"><ul className="clean-list">{chart.medications.map((medication) => <li key={medication.id}><strong>{medication.display}</strong><span>{medication.dose} · {medication.route}</span></li>)}</ul></Panel><Panel title="Discharge checklist"><div className="checklist">{chart.tasks.map((task) => <label key={task.id}><input type="checkbox" checked={task.completed} onChange={() => onToggleTask(task)} />{task.label}<small>{task.completed ? 'Complete' : 'Pending'}</small></label>)}</div></Panel></>}</div>;
  if (activity === 'Chart Review') return <TabbedPanel>{subTabs('Chart Review')}{subtabSummary('Longitudinal chart records', subtabRecords.length)}{subtabTable}</TabbedPanel>;
  if (activity === 'Results Review') return <TabbedPanel>{subTabs('Results Review')}{subtabSummary('Results and diagnostic findings', subtabRecords.length)}{subtabTable}</TabbedPanel>;
  if (activity === 'Flowsheets') return <TabbedPanel>{subTabs('Flowsheets')}{subtabSummary('Flowsheet documentation', subtabRecords.length)}{subtabTable}</TabbedPanel>;
  if (activity === 'MAR') return <TabbedPanel>{subTabs('MAR')}{subtabSummary('Medication administration records', chart.medications.length)}<table><thead><tr><th>MEDICATION</th><th>DOSE / ROUTE</th><th>07:00</th><th>19:00</th><th>STATUS</th></tr></thead><tbody>{chart.medications.map((medication) => <tr key={medication.id}><td><strong>{medication.display}</strong></td><td>{medication.dose}<small>{medication.route}</small></td><td className="mar-cell">{medication.status === 'active' ? '✓ Given' : 'Held'}</td><td className="mar-cell">Due</td><td>{medication.status}</td></tr>)}</tbody></table></TabbedPanel>;
  if (activity === 'Orders') return <TabbedPanel>{subTabs('Orders')}{subtabSummary('Orders and medication plans', chart.medications.length)}<div className="two-pane"><ul className="order-list">{chart.medications.map((medication) => <li key={medication.id}><strong>{medication.display}</strong><span>{medication.dose} · {medication.route}</span><em className={medication.status}>{medication.status}</em></li>)}</ul><div className="order-entry"><h3>Order entry</h3><p>Preference lists · SmartSets</p><p>Select an order to review or add a new order.</p><button className="primary">＋ New order</button></div></div></TabbedPanel>;
  if (activity === 'Notes') return <TabbedPanel>{subTabs('Notes')}{subtabSummary('Clinical documentation', chart.notes.length)}<div className="subtabs"><button className="primary">＋ New Note</button></div><div className="notes-list">{chart.notes.map((note) => <article key={note.id}><div><strong>{note.type}</strong><span>{formatDate(note.createdAt)} · {practitioners.get(note.authorId)}</span></div><p>{note.text}</p><small>SmartText · F2 wildcards · Sign on save</small></article>)}</div></TabbedPanel>;
  if (activity === 'Demographics') return <Panel title="Demographics"><div className="demographics"><Info label="Legal name" value={patientName(chart.patient)} /><Info label="MRN" value={chart.patient.mrn} /><Info label="Date of birth" value={chart.patient.birthDate} /><Info label="Sex" value={chart.patient.sex} /><Info label="Allergies" value={chart.patient.allergies.join(', ')} /><Info label="Code status" value={chart.patient.codeStatus} /><Info label="Encounter" value={`${chart.encounter?.type} · ${chart.encounter?.room}`} /><Info label="Admit date" value={chart.encounter ? formatDate(chart.encounter.startedAt) : '—'} /></div></Panel>;
  if (activity === 'Navigators') return <TabbedPanel>{subTabs('Navigators')}<div className="navigator-layout"><nav className="navigator-toc">{['Admission Navigator', 'Rounding Navigator', 'Transfer Navigator', 'Discharge Navigator'].map((item) => <button className={selectedSubtab === item ? 'selected-nav' : ''} key={item} onClick={() => setSelectedSubtab(item)}>{item}<span>{item === 'Rounding Navigator' ? 'In progress' : 'Open'}</span></button>)}</nav><div className="navigator-content"><h3>{selectedSubtab || 'Admission Navigator'}</h3><p>Complete required sections before signing today’s progress note.</p>{['Vitals and assessment', 'Active problems', 'Medication reconciliation', 'Orders / SmartSets', 'Follow-up plan'].map((item, index) => <label key={item}><input type="checkbox" defaultChecked={index < 2} />{item}<span>{index < 2 ? 'Complete' : 'Required'}</span></label>)}<button className="primary">Continue navigator</button></div></div></TabbedPanel>;
  return <Panel title={activity}><div className="placeholder-activity"><span>▦</span><h2>{activity}</h2><p>No records available for this activity.</p>{onPin && <button onClick={() => onPin(activity)}>Pin to compare</button>}</div></Panel>;
}
