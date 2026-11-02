import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ClipboardCheck, ClipboardList, Clock, FlaskConical, LayoutGrid, List, LogOut, Pill, Plus, RefreshCw, Search, Sparkles, User, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { NurseContext, Patient, PatientChart, Practitioner, Task, WorklistItem } from '@app/contracts';
import { EmptyState, Panel, TabbedPanel, Toast } from '@app/ui';
import { ActivityPage, ActivitySubTabs, ActivityTabButton, TabStrip, WindowPicker } from './activityChrome';
import { activitySubTabs, allActivities, defaultActivities, defaultCompareActivities, type Activity, type ActivityTabDragPayload, type ActivityTabLocation } from './activityTabs';
import { SidebarFrame } from './SidebarFrame';
import { chartNow, type ViewProps } from './chartData';
import { ChartReview } from './activities/ChartReview';
import { Demographics } from './activities/Demographics';
import { Flowsheets } from './activities/Flowsheets';
import { Mar } from './activities/Mar';
import { Navigators } from './activities/Navigators';
import { Notes } from './activities/Notes';
import { Orders } from './activities/Orders';
import { ResultsReview } from './activities/ResultsReview';
import { Summary } from './activities/Summary';
import { Synopsis } from './activities/Synopsis';

const patientName = (patient: Patient) => `${patient.name.family}, ${patient.name.given}`;
// Birth dates are date-only, which Date would otherwise read as UTC and show a day early in US time zones
const birthDateOf = (patient: Patient) => new Date(`${patient.birthDate}T00:00:00`);
const ageOf = (patient: Patient) => new Date().getFullYear() - birthDateOf(patient).getFullYear();
const ehrFetchHeaders = () => {
  const token = import.meta.env.EHR_WEB_API_TOKEN as string | undefined;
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
  const [centerSubtab, setCenterSubtab] = useState('');
  // What the nurse has open in the center, shared with the sidebar
  const nurseContext: NurseContext = { activity, subtab: centerSubtab || null };
  const [activities, setActivities] = useState<Activity[]>(defaultActivities);
  const [compareByPatient, setCompareByPatient] = useState<Record<string, ComparePaneState>>({});
  const [storyboardByPatient, setStoryboardByPatient] = useState<Record<string, StoryboardState>>({});
  const [draggedTab, setDraggedTab] = useState<Activity | null>(null);
  const [draggedCompareTab, setDraggedCompareTab] = useState<Activity | null>(null);
  const dragHandled = useRef(false);
  const [showCompare, setShowCompare] = useState(false);
  const [showPatientList, setShowPatientList] = useState(true);
  const [listStoryboardOpen, setListStoryboardOpen] = useState(true);
  const [notice, setNotice] = useState('');
  const [pickerLocation, setPickerLocation] = useState<ActivityTabLocation | null>(null);
  // The last sidebar source link followed; the center pane reopens at its sub-tab
  const [sourceJump, setSourceJump] = useState<{ activity: Activity; subtab: string; count: number } | null>(null);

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
  // A sidebar source link: open that activity and sub-tab in the center pane
  const openSource = useCallback((location: NurseContext) => {
    const tab = allActivities.find((item) => item === location.activity);
    if (!tab || tab === 'Sidebar') return;
    const subtabs = activitySubTabs[tab] ?? [];
    const subtab = location.subtab && subtabs.includes(location.subtab) ? location.subtab : subtabs[0] ?? '';
    setActivities((current) => current.includes(tab) ? current : [...current, tab]);
    setActivity(tab);
    // Set with the activity so the sidebar never sees the new activity paired with the old sub-tab
    setCenterSubtab(subtab);
    setSourceJump((current) => ({ activity: tab, subtab, count: (current?.count ?? 0) + 1 }));
  }, []);
  useEffect(() => {
    if (sourceJump && activity !== sourceJump.activity) setSourceJump(null);
  }, [activity, sourceJump]);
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
    setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, activities: next, active: compare.active === tab ? next[Math.max(0, compare.activities.indexOf(tab) - 1)] ?? null : compare.active } }));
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
    setOpenPatientIds((current) => current.includes(id) ? current : [...current, id]);
    setShowCompare(compareByPatient[id]?.open ?? false);
  };
  const closePatient = (id: string) => {
    setOpenPatientIds((current) => current.filter((patientId) => patientId !== id));
    if (id === selectedId) {
      const index = openPatientIds.indexOf(id);
      if (index > 0) openChart(openPatientIds[index - 1]);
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
    <nav className="global-toolbar"><button className="ehr-menu-button" onClick={() => announce('AiDA menu opened')}>AiDA <ChevronDown size={14} /></button><span className="toolbar-spacer" /><button onClick={() => announce('Demo logout is disabled')}><LogOut size={14} /> Log Out</button></nav>
    <div className="workspace-tabs"><button className={showPatientList ? 'icon-tab list-tab selected-workspace' : 'icon-tab list-tab'} onClick={() => setShowPatientList(true)} aria-label="Patient Lists" title="Patient Lists"><List size={16} /></button>{openPatientIds.map((id) => { const patient = patients.find((item) => item.id === id); return patient ? <button key={id} className={id === selectedId && !showPatientList ? 'patient-tab selected-workspace' : 'patient-tab'} onClick={() => openChart(id)}>{patientName(patient)} <span className="workspace-tab-close" onClick={(event) => { event.stopPropagation(); closePatient(id); }}><X size={12} /></span></button> : null; })}{chart && !showPatientList && <button className="icon-tab sidebar-launch" onClick={() => addCompareTab('Sidebar')} aria-label="Open sidebar" title="Sidebar"><Sparkles size={16} /></button>}</div>
    {notice && <Toast message={notice} />}
    <main className="workspace">{showPatientList ? <>{listStoryboardOpen && <MyListsStoryboard patients={patients} selectedId={selectedId} onSelect={openChart} />}<PatientList patients={patients} selectedId={selectedId} onSelect={openChart} onAction={announce} /></> : chart ? <>{storyboard.open ? <Storyboard chart={chart} practitioners={practitioners} /> : <div className="storyboard-placeholder" />}<section className="patient-content">
      <div className="activity-tabs"><TabStrip onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropTabInCenter(event)}>{activities.map((item) => <ActivityTabButton key={item} activity={item} location="center" selected={activity === item} onDragStart={() => { dragHandled.current = false; setDraggedTab(item); }} onDragEnd={() => { setDraggedTab(null); }} onDrop={(event) => dropTabInCenter(event, item)} onSelect={() => setActivity(item)} onContextMenu={(event) => { event.preventDefault(); pinTab(item); }} />)}</TabStrip><button className="tab-add-button" onClick={() => setPickerLocation('center')} aria-label="Add center window"><Plus size={18} /></button></div>
      <ChartActivity key={sourceJump?.activity === activity ? `source-${sourceJump.count}` : 'center'} activity={activity} initialSubtab={sourceJump?.activity === activity ? sourceJump.subtab : undefined} chart={chart} onToggleTask={toggleTask} practitioners={practitioners} onPin={pinTab} onClose={() => removeCenterTab(activity)} nurseContext={nurseContext} onOpenSource={openSource} onSubtabChange={setCenterSubtab} />
    </section>{showCompare && <aside className="compare-pane" style={{ width: compare.width }} onDragOver={(event) => event.preventDefault()} onDrop={dropTabInCompare}><div className="compare-resize-handle" onPointerDown={resizeCompare} role="separator" aria-label="Resize compare pane" /><div className="compare-tabs"><TabStrip>{compare.activities.map((item) => <ActivityTabButton key={item} activity={item} location="compare" selected={compare.active === item} onDragStart={() => { dragHandled.current = false; setDraggedCompareTab(item); }} onDragEnd={() => { setDraggedCompareTab(null); }} onDrop={(event) => dropTabInCompare(event, item)} onSelect={() => setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, active: item } }))} />)}</TabStrip></div><div className="compare-content">{chart && compare.active ? <ChartActivity activity={compare.active} chart={chart} onToggleTask={toggleTask} practitioners={practitioners} onPin={pinTab} onClose={() => removeCompareTab(compare.active as Activity)} initialSubtab={compare.activeSubtabs[compare.active]} compact nurseContext={nurseContext} onOpenSource={openSource} /> : <EmptyState icon={<Plus size={28} />} title="Empty compare pane" detail="Use the plus button to add a tab." />}</div></aside>}</> : null}</main>
    {showPatientList && <button className={listStoryboardOpen ? 'storyboard-pull-tab pull-open' : 'storyboard-pull-tab'} onClick={() => setListStoryboardOpen(!listStoryboardOpen)} aria-label={listStoryboardOpen ? 'Close My Lists sidebar' : 'Open My Lists sidebar'}>{listStoryboardOpen ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}</button>}
    {chart && !showPatientList && <><button className={storyboard.open ? 'storyboard-pull-tab pull-open' : 'storyboard-pull-tab'} onClick={() => setStoryboardByPatient((current) => ({ ...current, [selectedId]: { ...storyboard, open: !storyboard.open } }))} aria-label={storyboard.open ? 'Close patient information sidebar' : 'Open patient information sidebar'}>{storyboard.open ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}</button>
    <button className={showCompare ? 'compare-pull-tab pull-open' : 'compare-pull-tab'} style={{ right: showCompare ? compare.width : 0 }} onClick={() => { const open = !showCompare; setShowCompare(open); updateCompare({ open }); }} onDragOver={(event) => event.preventDefault()} onDrop={dropTabInCompare} aria-label={showCompare ? 'Close compare pane' : 'Open compare pane'}>{showCompare ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}</button></>}
    {pickerLocation && <WindowPicker location={pickerLocation} activities={pickerLocation === 'center' ? activities : compare.activities} allActivities={allActivities} onAdd={pickerLocation === 'center' ? addCenterTab : addCompareTab} onClose={() => setPickerLocation(null)} />}
  </div>;
}

function MyListsStoryboard({ patients, selectedId, onSelect }: { patients: Patient[]; selectedId: string; onSelect: (id: string) => void }) {
  const [expanded, setExpanded] = useState(true);
  return <aside className="storyboard list-storyboard"><h2>My Lists</h2><button className="list-tree-item" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>{expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}<List size={14} /> My Patients</button>{expanded && patients.map((patient) => <button key={patient.id} className={`list-tree-item list-tree-patient ${selectedId === patient.id ? 'list-tree-selected' : ''}`} onClick={() => onSelect(patient.id)}><User size={14} /> {patientName(patient)}</button>)}</aside>;
}

const encounterHours = (chart: PatientChart) => chart.encounter ? Math.floor((chartNow(chart) - new Date(chart.encounter.startedAt).getTime()) / 3_600_000) : -1;
const encounterDuration = (chart: PatientChart) => {
  const hours = encounterHours(chart);
  if (hours < 0) return '—';
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
};
const signedHeldCount = ({ orders }: PatientChart) => orders.filter((item) => item.status === 'signed-held').length;
const medFlagCount = (chart: PatientChart) => chart.administrations.filter((item) => item.status === 'due' && new Date(item.scheduledAt).getTime() < chartNow(chart)).length + chart.orders.filter((item) => item.category === 'Medications' && item.status === 'pended').length;
const flagCount = (icon: ReactNode, count: number) => count > 0 ? <span className="list-flag">{icon} {count}</span> : '—';
const openWorklist = (chart: PatientChart, kind: WorklistItem['kind']) => chart.worklist.filter((item) => item.kind === kind && !item.completedAt);
// A worklist column: icon and count of open items, red once any is past due, with the items in the tooltip
const worklistColumn = (kind: WorklistItem['kind'], icon: ReactNode) => ({
  value: (chart: PatientChart) => {
    const items = openWorklist(chart, kind);
    if (items.length === 0) return '—';
    const overdue = items.some((item) => item.dueAt && new Date(item.dueAt).getTime() < chartNow(chart));
    return <span className={overdue ? 'list-flag list-flag-overdue' : 'list-flag'} title={items.map((item) => item.label).join('\n')}>{icon}{items.length > 1 && ` ${items.length}`}</span>;
  },
  sort: (chart: PatientChart) => openWorklist(chart, kind).length,
});
// Columns sort on their displayed text unless they define `sort`
const listColumns: { label: string; width: number; value: (chart: PatientChart, practitioners: Map<string, Practitioner>) => ReactNode; sort?: (chart: PatientChart) => string | number }[] = [
  { label: 'Patient Name', width: 120, value: ({ patient }) => patientName(patient) },
  { label: 'Unit', width: 80, value: ({ encounter }) => encounter?.department ?? '—' },
  { label: 'Bed', width: 60, value: ({ encounter }) => encounter?.room ?? '—' },
  { label: 'Patient Location', width: 80, value: ({ patient }) => patient.profile.location },
  { label: 'DOB', width: 76, value: ({ patient }) => birthDateOf(patient).toLocaleDateString(), sort: ({ patient }) => patient.birthDate },
  { label: 'Age', width: 56, value: ({ patient }) => `${ageOf(patient)}-year old`, sort: ({ patient }) => ageOf(patient) },
  { label: 'Sex', width: 34, value: ({ patient }) => patient.sex },
  { label: 'MRN', width: 90, value: ({ patient }) => patient.mrn },
  { label: 'Signed/Held', width: 72, value: (chart) => flagCount(<ClipboardCheck size={14} />, signedHeldCount(chart)), sort: signedHeldCount },
  { label: 'ISO', width: 36, value: ({ patient }) => patient.profile.isolation === 'None' ? '—' : patient.profile.isolation },
  { label: 'Enc Duration', width: 58, value: encounterDuration, sort: encounterHours },
  { label: 'Service', width: 86, value: ({ patient }, practitioners) => practitioners.get(patient.profile.attendingId)?.department ?? '—' },
  { label: 'Problem', width: 150, value: ({ conditions, encounter }) => conditions.find((item) => item.principal)?.display ?? encounter?.reason ?? '—' },
  { label: 'Discharge Date', width: 82, value: ({ patient }) => patient.profile.expectedDischarge },
  { label: 'Unackn Orders', width: 58, ...worklistColumn('unacknowledged-order', <ClipboardList size={14} />) },
  { label: 'Med Overdue Pended', width: 64, value: (chart) => flagCount(<Pill size={14} />, medFlagCount(chart)), sort: medFlagCount },
  { label: 'Panic Rslt', width: 46, ...worklistColumn('panic-result', <FlaskConical size={14} />) },
  { label: 'Reassess Pain', width: 56, ...worklistColumn('pain-reassessment', <Clock size={14} />) },
  { label: 'Shift Req Doc', width: 44, ...worklistColumn('shift-documentation', <Clock size={14} />) },
  { label: 'Admit Req Doc', width: 44, ...worklistColumn('admission-documentation', <Clock size={14} />) },
  { label: 'Attend Prov', width: 96, value: ({ patient }, practitioners) => practitioners.get(patient.profile.attendingId)?.name ?? '—' },
];

function PatientList({ patients, selectedId, onSelect, onAction }: { patients: Patient[]; selectedId: string; onSelect: (id: string) => void; onAction: (message: string) => void }) {
  const [filter, setFilter] = useState('');
  const [charts, setCharts] = useState<PatientChart[]>([]);
  const [practitioners, setPractitioners] = useState<Map<string, Practitioner>>(new Map());
  const [refreshCount, setRefreshCount] = useState(0);
  useEffect(() => {
    void Promise.all([
      fetchJson<Practitioner[]>('/api/ehr/practitioners', { headers: ehrFetchHeaders() }),
      Promise.all(patients.map((patient) => fetchJson<PatientChart>(`/api/ehr/patients/${patient.id}`, { headers: ehrFetchHeaders() }))),
    ]).then(([items, loaded]) => {
      setPractitioners(new Map(items.map((item) => [item.id, item])));
      setCharts(loaded);
    }).catch((error: Error) => onAction(`Unable to load patient list: ${error.message}`));
  }, [patients, refreshCount]);
  const [sort, setSort] = useState({ label: 'Patient Name', ascending: true });
  const [widths, setWidths] = useState<Record<string, number>>(() => Object.fromEntries(listColumns.map((column) => [column.label, column.width])));
  const sortColumn = listColumns.find((column) => column.label === sort.label)!;
  const sortKey = (chart: PatientChart) => sortColumn.sort ? sortColumn.sort(chart) : String(sortColumn.value(chart, practitioners));
  const compareCharts = (a: PatientChart, b: PatientChart) => {
    const [left, right] = [sortKey(a), sortKey(b)];
    const order = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), undefined, { numeric: true });
    return sort.ascending ? order : -order;
  };
  const visibleCharts = charts
    .filter(({ patient }) => `${patientName(patient)} ${patient.mrn}`.toLowerCase().includes(filter.toLowerCase()))
    .sort(compareCharts);
  const toggleSort = (label: string) => setSort((current) => ({ label, ascending: current.label === label ? !current.ascending : true }));
  const resizeColumn = (event: ReactPointerEvent<HTMLSpanElement>, label: string) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = widths[label];
    const move = (moveEvent: PointerEvent) => setWidths((current) => ({ ...current, [label]: Math.max(30, startWidth + moveEvent.clientX - startX) }));
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  };
  return <section className="patient-list"><div className="list-header"><h1>My Patients</h1><span className="list-count">{patients.length} {patients.length === 1 ? 'Patient' : 'Patients'}</span><span className="toolbar-spacer" /><span className="list-refreshed">Refreshed just now</span><button className="list-refresh" onClick={() => setRefreshCount(refreshCount + 1)} aria-label="Refresh patient list" title="Refresh"><RefreshCw size={14} /></button><input placeholder="Search patients" value={filter} onChange={(event) => setFilter(event.target.value)} /></div><div className="list-table"><table style={{ minWidth: Object.values(widths).reduce((total, width) => total + width, 0) }}><colgroup>{listColumns.map((column) => <col key={column.label} style={{ width: widths[column.label] }} />)}<col /></colgroup><thead><tr>{listColumns.map((column) => <th key={column.label} aria-sort={sort.label === column.label ? (sort.ascending ? 'ascending' : 'descending') : 'none'}><button className="list-sort" onClick={() => toggleSort(column.label)}>{sort.label === column.label && (sort.ascending ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}{column.label}</button><span className="list-resize-handle" onPointerDown={(event) => resizeColumn(event, column.label)} role="separator" aria-label={`Resize ${column.label} column`} /></th>)}<th /></tr></thead><tbody>{visibleCharts.map((chart) => <tr key={chart.patient.id} className={selectedId === chart.patient.id ? 'row-selected' : ''} tabIndex={0} onClick={() => onSelect(chart.patient.id)} onKeyDown={(event) => { if (event.key === 'Enter') onSelect(chart.patient.id); }}>{listColumns.map((column) => <td key={column.label}>{column.value(chart, practitioners)}</td>)}<td /></tr>)}</tbody></table></div></section>;
}

function Storyboard({ chart, practitioners }: { chart: PatientChart; practitioners: Map<string, string> }) {
  const { patient, encounter, observations, medications } = chart;
  const { profile } = patient;
  const age = ageOf(patient);
  const sexLabel = { F: 'Female', M: 'Male', X: 'Other' }[patient.sex];
  const shortDate = (value: string) => new Date(value).toLocaleDateString();
  const admittedDays = encounter ? Math.floor((Date.now() - new Date(encounter.startedAt).getTime()) / 86_400_000) + 1 : 0;
  const weightKg = observations.find((item) => item.code.code === 'weight')?.value;
  const heightIn = profile.heightCm / 2.54;
  const bmi = weightKg ? weightKg / (profile.heightCm / 100) ** 2 : null;
  // Seed data is static, so "last 36 hours" is measured back from the newest result rather than the wall clock
  const newest = Math.max(...observations.map((item) => new Date(item.effectiveAt).getTime()));
  const newLabs = observations.filter((item) => item.category === 'laboratory' && newest - new Date(item.effectiveAt).getTime() <= 36 * 3_600_000).length;
  const activeMeds = medications.filter((item) => item.kind !== 'home' && item.status === 'active').length;
  const line = (label: string, value: string) => <p className="story-line">{label}: <strong>{value}</strong></p>;
  return <aside className="storyboard"><div className="storyboard-header"><div className="patient-avatar">{patient.name.given[0]}{patient.name.family[0]}</div></div><h2>{patientName(patient)}</h2><p className="muted">{sexLabel}, {age} y.o., {birthDateOf(patient).toLocaleDateString()}</p><p className="mrn">MRN: {patient.mrn}</p>
    <div className="story-lines">{line('Language', profile.language)}{line('Bed', encounter?.room ?? '—')}{line('Cur Location', profile.location)}{line('Code', patient.codeStatus)}{line('Legal Guardian', profile.legalGuardian)}{line('Primary Cvg', profile.primaryCoverage)}</div>
    <label className="story-search"><Search size={14} /> <input placeholder="Search (Ctrl+Space)" /></label>
    <div className="story-lines">{line('COVID-19 Vaccine', profile.covidVaccine)}{line('Isolation', profile.isolation)}</div>
    <div className="story-attending"><span className="story-attending-avatar">{(practitioners.get(profile.attendingId) ?? '?').replace('Dr. ', '').split(' ').map((part) => part[0]).join('')}</span><div><strong>{practitioners.get(profile.attendingId)}</strong><span>Attending</span></div></div>
    <div className="story-lines"><p className="story-line alert">Allergies: <strong>{patient.allergies.join(', ')}</strong></p></div>
    <div className="story-lines"><label className="story-heading">ADMITTED: {encounter ? shortDate(encounter.startedAt) : '—'} ({admittedDays} D)</label>{line('Patient Class', encounter?.type ?? '—')}{line('Admit to INPT', encounter ? shortDate(encounter.startedAt) : '—')}<p className="story-line">{profile.expectedDischarge}</p><p className="story-line">GMLOS: {profile.gmlos}</p>{chart.conditions.filter((condition) => condition.status === 'active').map((condition) => <p key={condition.id} className="story-line">{condition.display}</p>)}</div>
    <div className="story-lines">{line('Ht', `${profile.heightCm} cm (${Math.floor(heightIn / 12)}' ${Math.round(heightIn % 12)}")`)}{weightKg && line('Last Wt', `${weightKg} kg (${Math.round(weightKg * 2.20462)} lb)`)}{bmi && line('BMI', `${bmi.toFixed(2)} kg/m²`)}</div>
    <div className="story-lines"><label className="story-heading">NEW RESULTS (LAST 36H)</label><p className="story-line">Lab ({newLabs})</p></div>
    <div className="story-lines"><label className="story-heading">ACTIVE MEDS ({activeMeds})</label></div>
    <div className="story-lines"><label className="story-heading">CARE TEAM</label>{chart.assignments.filter((assignment) => !assignment.endedAt).map((assignment) => <p key={assignment.id} className="story-line">{practitioners.get(assignment.practitionerId)}</p>)}</div></aside>;
}

type ActivityProps = { activity: Activity; chart: PatientChart; onToggleTask: (task: Task) => void; practitioners: Map<string, string>; onPin?: (activity: Activity, subtab?: string) => void; initialSubtab?: string; compact?: boolean; nurseContext: NurseContext; onOpenSource: (location: NurseContext) => void };

// One activity as a page: toolbar, sub-tabs and content share the page background.
function ChartActivity({ onClose, onSubtabChange, ...props }: ActivityProps & { onClose: () => void; onSubtabChange?: (subtab: string) => void }) {
  const { activity, initialSubtab } = props;
  const [selectedSubtab, setSelectedSubtab] = useState(initialSubtab ?? activitySubTabs[activity]?.[0] ?? '');
  useEffect(() => setSelectedSubtab(initialSubtab ?? activitySubTabs[activity]?.[0] ?? ''), [activity, initialSubtab]);
  useEffect(() => onSubtabChange?.(selectedSubtab), [selectedSubtab, onSubtabChange]);
  return <ActivityPage title={activity} onClose={onClose} subtabs={<ActivitySubTabs activity={activity} selected={selectedSubtab} onChange={setSelectedSubtab} />}>
    <ActivityBody {...props} selectedSubtab={selectedSubtab} />
  </ActivityPage>;
}

const activityViews: Partial<Record<Activity, (props: ViewProps) => React.ReactNode>> = {
  Summary, 'Chart Review': ChartReview, 'Results Review': ResultsReview, Flowsheets, MAR: Mar, Orders, Notes, Synopsis, Demographics, Navigators,
};
// These lay out their own panels on the page background; the rest sit in one full-width panel
const boardActivities: Activity[] = ['Summary', 'Demographics'];

function ActivityBody({ activity, chart, onToggleTask, practitioners, onPin, compact = false, selectedSubtab, nurseContext, onOpenSource }: ActivityProps & { selectedSubtab: string }) {
  const View = activityViews[activity];
  if (activity === 'Sidebar') return <SidebarFrame patientId={chart.patient.id} context={nurseContext} onOpenSource={onOpenSource} />;
  // Keyed by patient so per-view state (selected row, filters) resets when the chart changes
  if (View) {
    const view = <View key={chart.patient.id} chart={chart} practitioners={practitioners} subtab={selectedSubtab} compact={compact} onToggleTask={onToggleTask} />;
    return boardActivities.includes(activity) ? view : <TabbedPanel>{view}</TabbedPanel>;
  }
  return <Panel title={activity}><div className="placeholder-activity"><span><LayoutGrid size={32} /></span><h2>{activity}</h2><p>No records available for this activity.</p>{onPin && <button onClick={() => onPin(activity)}>Pin to compare</button>}</div></Panel>;
}
