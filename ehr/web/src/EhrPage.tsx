import { AppWindow, BedSingle, Bell, Calendar, ChartColumn, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ClipboardCheck, ClipboardList, Clock, Download, FlaskConical, IdCard, Inbox, LayoutGrid, Lightbulb, List, Lock, LogOut, MessageSquare, Pill, Pin, Plus, Presentation, Printer, RefreshCw, RotateCcw, Search, Stethoscope, User, UserSearch, Wrench, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { NurseContext, Patient, PatientChart, PatientList as PatientListData, PatientStage, Practitioner, Task, WorklistItem } from '@app/contracts';
import { EmptyState, Panel, TabbedPanel, Toast } from '@app/ui';
import { ActivityPage, ActivitySubTabs, ActivityTabButton, TabStrip, WindowPicker } from './activityChrome';
import { activitySubTabs, allActivities, defaultActivities, defaultCompareActivities, type Activity, type ActivityTabLocation } from './activityTabs';
import { DemoGuide, type DemoStep } from './DemoGuide';
import { DockOverlay, type DockRect, type DockZone } from './DockOverlay';
import { AidaSlot, useAida } from './aida';
import { chartNow, type ViewProps } from './chartData';
import { ChartReview } from './activities/ChartReview';
import { Flowsheets } from './activities/Flowsheets';
import { History } from './activities/History';
import { IntakeOutput } from './activities/IntakeOutput';
import { Mar } from './activities/Mar';
import { Navigators } from './activities/Navigators';
import { Notes } from './activities/Notes';
import { Orders } from './activities/Orders';
import { Results } from './activities/Results';
import { SidebarSummary } from './activities/SidebarSummary';
import { Summary } from './activities/Summary';
import { Teams } from './activities/Teams';
import { fetchRetry } from './fetchRetry';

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
  const response = await fetchRetry(url, init);
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`${response.status} ${response.statusText}${detail ? `: ${detail}` : ''}`);
  }
  return response.json() as Promise<T>;
};
type ComparePaneState = { activities: Activity[]; active: Activity | null; activeSubtabs: Partial<Record<Activity, string>>; open: boolean; width: number };
// The right pane opens at a third of the window
const defaultCompare = (): ComparePaneState => ({ activities: defaultCompareActivities, active: defaultCompareActivities[0] ?? null, activeSubtabs: {}, open: false, width: Math.round(window.innerWidth / 3) });
// A tab being dragged (or one of its sub-tabs), and the panes measured when the drag began
type DockDrag = { tab: Activity; source: ActivityTabLocation; subtab?: string; center: DockRect; compare: DockRect | null };
// Puts tab at index in list, where index counts positions in the list before the tab was taken out
const insertAt = (list: Activity[], tab: Activity, index?: number) => {
  const from = list.indexOf(tab);
  const next = list.filter((item) => item !== tab);
  const at = index === undefined ? next.length : from >= 0 && from < index ? index - 1 : index;
  next.splice(Math.min(at, next.length), 0, tab);
  return next;
};
type StoryboardState = { open: boolean };
export function EhrPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedId, setSelectedId] = useState('');
  // Epic "My Lists": the demo has one list with both patients
  const [lists, setLists] = useState<PatientListData[]>([]);
  const [listId, setListId] = useState('');
  const [openPatientIds, setOpenPatientIds] = useState<string[]>([]);
  const [chart, setChart] = useState<PatientChart | null>(null);
  // Every chart loaded so far, by patient: opening a patient shows theirs at once while it's fetched
  // again, instead of a blank page (the patient list has loaded them all already)
  const charts = useRef(new Map<string, PatientChart>());
  useEffect(() => {
    if (chart) charts.current.set(chart.patient.id, chart);
  }, [chart]);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  // Where each patient's stay stands; the stage menu moves the open patient to another stage
  const [patientStages, setPatientStages] = useState<PatientStage[]>([]);
  // Bumped when the open patient's chart changes on the server, to load it again
  const [chartVersion, setChartVersion] = useState(0);
  const [practitioners, setPractitioners] = useState<Map<string, string>>(new Map());
  const [activity, setActivity] = useState<Activity>('Summary');
  // The center tabs in the order they were last selected, so closing or moving the selected one goes
  // back to the one before it rather than its neighbour
  const centerHistory = useRef<Activity[]>([]);
  useEffect(() => {
    centerHistory.current = [...centerHistory.current.filter((item) => item !== activity), activity];
  }, [activity]);
  // The sub-tab each center tab was last on, so going back to a tab goes back to its sub-tab too
  const centerSubtabs = useRef<Partial<Record<Activity, string>>>({});
  const previousCenter = (remaining: Activity[], leaving: Activity) =>
    [...centerHistory.current].reverse().find((item) => item !== leaving && remaining.includes(item)) ?? remaining[Math.max(0, activities.indexOf(leaving) - 1)] ?? 'Summary';
  const showPreviousCenter = (remaining: Activity[], leaving: Activity) => {
    const next = previousCenter(remaining, leaving);
    const subtab = centerSubtabs.current[next];
    setActivity(next);
    if (!subtab) return;
    setCenterSubtab(subtab);
    setSourceJump((current) => ({ activity: next, subtab, count: (current?.count ?? 0) + 1 }));
  };
  const [centerSubtab, setCenterSubtab] = useState('');
  // What the nurse has open in the center, shared with the sidebar. With Sidebar Summary or aida in
  // the center, it keeps describing the last chart activity open there.
  const lastContext = useRef<NurseContext>({ activity: 'Summary', subtab: null });
  if (activity !== 'Sidebar Summary' && activity !== 'AiDA') lastContext.current = { activity, subtab: centerSubtab || null };
  const nurseContext = lastContext.current;
  const [activities, setActivities] = useState<Activity[]>(defaultActivities);
  const [compareByPatient, setCompareByPatient] = useState<Record<string, ComparePaneState>>({});
  const [storyboardByPatient, setStoryboardByPatient] = useState<Record<string, StoryboardState>>({});
  const [dockDrag, setDockDrag] = useState<DockDrag | null>(null);
  const [dockZone, setDockZone] = useState<DockZone | null>(null);
  const centerRef = useRef<HTMLElement>(null);
  const centerTabsRef = useRef<HTMLDivElement>(null);
  const compareContentRef = useRef<HTMLDivElement>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [showPatientList, setShowPatientList] = useState(true);
  const [listStoryboardOpen, setListStoryboardOpen] = useState(true);
  const [notice, setNotice] = useState('');
  const [resetting, setResetting] = useState(false);
  const [pickerLocation, setPickerLocation] = useState<ActivityTabLocation | null>(null);
  // The last sidebar source link followed; the center pane reopens at its sub-tab
  const [sourceJump, setSourceJump] = useState<{ activity: Activity; subtab: string; recordId?: string; count: number } | null>(null);
  // Demo mode grays out everything but the demo path: patient list → Summary › Overview or
  // Navigators › Discharge → the AI sidebar, which shows rule-built views instead of calling a model.
  // The step follows from what's on screen, so the usual controls move through it as well as the guide.
  const [demo, setDemo] = useState(false);
  // The AI sidebar: an 'AiDA' tab in either pane, whose panel shows when the tab is selected
  const { aida, state: aidaState, nodes: aidaNodes, shown: aidaShown, chartChanged: aidaChartChanged, taskChanged: aidaTaskChanged, reset: resetAida } = useAida({
    // The selected patient at once, not after their chart arrives: the sidebar server reads the chart
    // itself, and the sidebar mustn't keep showing the previous patient meanwhile
    patientId: !showPatientList && selectedId ? selectedId : null,
    tab: nurseContext,
    demo,
    onOpenSource: (location, recordId) => openSource(location, recordId),
    onToggleTask: (taskId, completed) => patchTask(taskId, completed),
    onError: (message) => announce(message),
  });
  const demoStep: DemoStep | null = !demo ? null : showPatientList || !chart ? 'patient' : aidaShown ? 'sidebar' : 'chart';

  useEffect(() => { document.title = 'Hyperspace - Production - Inpatient Nursing - Alex Rivera, RN'; }, []);
  useEffect(() => {
    void fetchJson<Practitioner[]>('/api/ehr/practitioners', { headers: ehrFetchHeaders() })
      .then((items) => setPractitioners(new Map(items.map((item) => [item.id, item.name]))))
      .catch((error: Error) => setNotice(`Unable to load practitioners: ${error.message}`));
    // Every page load starts the demo over, like Reset: both patients at their first stage, as seeded.
    // The patients load after it, so no chart from before the reset shows.
    void fetchJson<PatientStage[]>('/api/ehr/reset', { method: 'POST', headers: ehrFetchHeaders() })
      .then((stages) => {
        setPatientStages(stages);
        return fetchJson<Patient[]>('/api/ehr/patients', { headers: ehrFetchHeaders() });
      })
      .then(setPatients)
      .catch((error: Error) => setNotice(`Unable to load patients: ${error.message}`));
    void fetchJson<PatientListData[]>('/api/ehr/patient-lists', { headers: ehrFetchHeaders() })
      .then((items) => {
        setLists(items);
        setListId((current) => current || items[0]?.id || '');
      })
      .catch((error: Error) => setNotice(`Unable to load patient lists: ${error.message}`));
  }, []);
  useEffect(() => {
    if (!selectedId) return;
    // Another patient's chart never shows beside this one: theirs from the list, or nothing yet
    setChart((shown) => shown?.patient.id === selectedId ? shown : charts.current.get(selectedId) ?? null);
    // A chart that arrives after the nurse picked another patient is dropped
    let current = true;
    void fetchJson<PatientChart>(`/api/ehr/patients/${selectedId}`, { headers: ehrFetchHeaders() })
      .then((loaded) => { if (current) setChart(loaded); })
      .catch((error: Error) => setNotice(`Unable to load chart: ${error.message}`));
    return () => { current = false; };
  }, [selectedId, chartVersion]);
  const compare = compareByPatient[selectedId] ?? defaultCompare();
  const currentList = lists.find((item) => item.id === listId);
  const listPatients = currentList ? currentList.patientIds.flatMap((id) => patients.filter((patient) => patient.id === id)) : patients;
  const storyboard = storyboardByPatient[selectedId] ?? { open: true };
  // Writes a checklist task and shows it in the chart; the sidebar's checklist waits for this answer
  const patchTask = async (taskId: string, completed: boolean) => {
    const updated = await fetchJson<Task>(`/api/ehr/patients/${selectedId}/tasks/${taskId}`, { method: 'PATCH', headers: { 'content-type': 'application/json', ...ehrFetchHeaders() }, body: JSON.stringify({ completed }) });
    setChart((current) => current ? { ...current, tasks: current.tasks.map((item) => item.id === updated.id ? updated : item) } : current);
    return updated;
  };
  // The stage menu: the open patient's chart becomes their stay at that stage, and the sidebar
  // checks what changed
  const openStage = patientStages.find((item) => item.patientId === selectedId);
  // The menu shows the new stage at once and goes back if the change fails. The EHR shows the new
  // chart first; aida hears of it only after the page has drawn it, and checks the stage in the background.
  const [aidaPending, setAidaPending] = useState<string | null>(null);
  const changeStage = async (stage: number) => {
    const id = selectedId;
    const before = patientStages.find((item) => item.patientId === id);
    if (!before || before.stage === stage) return;
    const showStage = (shown: PatientStage) => setPatientStages((current) => current.map((item) => item.patientId === id ? shown : item));
    showStage({ ...before, stage });
    try {
      const updated = await fetchJson<{ stage: PatientStage; chart: PatientChart }>(`/api/ehr/patients/${id}/stage`, { method: 'PUT', headers: { 'content-type': 'application/json', ...ehrFetchHeaders() }, body: JSON.stringify({ stage }) });
      showStage(updated.stage);
      charts.current.set(id, updated.chart);
      if (selectedRef.current === id) setChart(updated.chart);
      setAidaPending(id);
    } catch (error) {
      showStage(before);
      announce(`Unable to change the stage: ${(error as Error).message}`);
    }
  };
  useEffect(() => {
    if (!aidaPending) return;
    // After the browser has painted the new chart
    let timer = 0;
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        aidaChartChanged(aidaPending);
        setAidaPending(null);
      }, 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [aidaPending]);
  // A task ticked in the EHR's own checklist shows at once, and goes back if the save fails; the
  // sidebar shows it as the nurse's action
  const toggleTask = (task: Task) => {
    const showTask = (shown: Task) => setChart((current) => current ? { ...current, tasks: current.tasks.map((item) => item.id === shown.id ? shown : item) } : current);
    showTask({ ...task, completed: !task.completed });
    patchTask(task.id, !task.completed)
      .then((updated) => aidaTaskChanged(updated.id, updated.completed, updated.completedAt))
      .catch((error: Error) => {
        showTask(task);
        announce(`Unable to update the task: ${error.message}`);
      });
  };
  // The demo's Reset: both patients back at their first stage as seeded, every chart closed, and a
  // fresh sidebar
  const resetDemo = async () => {
    setResetting(true);
    try {
      setPatientStages(await fetchJson<PatientStage[]>('/api/ehr/reset', { method: 'POST', headers: ehrFetchHeaders() }));
    } catch (error) {
      announce(`Unable to reset: ${(error as Error).message}`);
      return;
    } finally {
      setResetting(false);
    }
    resetAida();
    charts.current.clear();
    setOpenPatientIds([]);
    setSelectedId('');
    setChart(null);
    setCompareByPatient({});
    setStoryboardByPatient({});
    setActivities(defaultActivities);
    setActivity('Summary');
    setCenterSubtab('');
    setSourceJump(null);
    setShowCompare(false);
    setShowPatientList(true);
    setChartVersion((version) => version + 1);
    announce('Demo reset');
  };
  const updateCompare = (change: Partial<ComparePaneState>) => {
    const current = compareByPatient[selectedId] ?? defaultCompare();
    setCompareByPatient((all) => ({ ...all, [selectedId]: { ...current, ...change } }));
  };
  // Moves a tab between the center and the right pane, or within one, inserting it at index (default:
  // the end). A right pane left empty closes.
  const moveTab = (tab: Activity, from: ActivityTabLocation, to: ActivityTabLocation, index?: number) => {
    if (from === to) {
      if (to === 'center') setActivities(insertAt(activities, tab, index));
      else updateCompare({ activities: insertAt(compare.activities, tab, index) });
      return;
    }
    if (to === 'compare') {
      const rest = activities.filter((item) => item !== tab);
      setActivities(rest);
      if (activity === tab) showPreviousCenter(rest, tab);
      // The tab reopens on the sub-tab it had in the center
      const activeSubtabs = activity === tab && centerSubtab ? { ...compare.activeSubtabs, [tab]: centerSubtab } : compare.activeSubtabs;
      updateCompare({ activities: insertAt(compare.activities, tab, index), active: tab, activeSubtabs, open: true });
      setShowCompare(true);
      return;
    }
    const rest = compare.activities.filter((item) => item !== tab);
    updateCompare({ activities: rest, active: compare.active === tab ? rest[Math.max(0, compare.activities.indexOf(tab) - 1)] ?? null : compare.active, open: rest.length > 0 });
    if (rest.length === 0) setShowCompare(false);
    setActivities(insertAt(activities, tab, index));
    setActivity(tab);
  };
  const pinTab = (tab: Activity, subtab?: string) => {
    setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, activities: compare.activities.includes(tab) ? compare.activities : [...compare.activities, tab], active: tab, activeSubtabs: subtab ? { ...compare.activeSubtabs, [tab]: subtab } : compare.activeSubtabs, open: true } }));
    setShowCompare(true);
  };
  // Adding a tab that's open in the other pane moves it here
  const addCenterTab = (tab: Activity) => {
    setPickerLocation(null);
    if (compare.activities.includes(tab)) {
      moveTab(tab, 'compare', 'center');
      return;
    }
    if (tab === 'AiDA') aida?.open();
    setActivities((current) => current.includes(tab) ? current : [...current, tab]);
    setActivity(tab);
  };
  const addCompareTab = (tab: Activity) => {
    if (activities.includes(tab)) {
      moveTab(tab, 'center', 'compare');
      setPickerLocation(null);
      return;
    }
    setShowCompare(true);
    if (tab === 'AiDA') aida?.open();
    setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, activities: compare.activities.includes(tab) ? compare.activities : [...compare.activities, tab], active: tab, open: true } }));
    setPickerLocation(null);
  };
  // A sidebar source link: open that activity and sub-tab in the center pane
  const openSource = useCallback((location: NurseContext, recordId?: string) => {
    const tab = allActivities.find((item) => item === location.activity);
    if (!tab) return;
    // The demo only goes to its two pages
    const demoSubtab = tab === 'Summary' ? 'Overview' : tab === 'Navigators' ? 'Discharge' : null;
    if (demo && !demoSubtab) {
      announce(`${tab} isn't part of the demo`);
      return;
    }
    const subtabs = activitySubTabs[tab] ?? [];
    const subtab = demo && demoSubtab ? demoSubtab : location.subtab && subtabs.includes(location.subtab) ? location.subtab : subtabs[0] ?? '';
    setActivities((current) => current.includes(tab) ? current : [...current, tab]);
    setActivity(tab);
    // Set with the activity so the sidebar never sees the new activity paired with the old sub-tab
    setCenterSubtab(subtab);
    setSourceJump((current) => ({ activity: tab, subtab, recordId, count: (current?.count ?? 0) + 1 }));
  }, [demo]);
  useEffect(() => {
    if (sourceJump && activity !== sourceJump.activity) setSourceJump(null);
  }, [activity, sourceJump]);
  const removeCenterTab = (tab: Activity) => {
    const next = activities.filter((item) => item !== tab);
    setActivities(next);
    if (activity === tab) showPreviousCenter(next, tab);
  };
  const removeCompareTab = (tab: Activity) => {
    const next = compare.activities.filter((item) => item !== tab);
    setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, activities: next, active: compare.active === tab ? next[Math.max(0, compare.activities.indexOf(tab) - 1)] ?? null : compare.active } }));
    if (compare.active === tab && next.length === 0) setPickerLocation(null);
  };
  const openChart = (id: string) => {
    setSelectedId(id);
    setShowPatientList(false);
    setOpenPatientIds((current) => current.includes(id) ? current : [...current, id]);
    setShowCompare(compareByPatient[id]?.open ?? false);
    // A newly opened patient starts on Summary, not the tab the previous patient was on
    if (demo || !openPatientIds.includes(id)) showSummary();
  };
  const showSummary = () => openSource({ activity: 'Summary', subtab: 'Overview' });
  const showDischarge = () => openSource({ activity: 'Navigators', subtab: 'Discharge' });
  const openSidebar = () => aida?.open();
  // aida opens at 33% of the EHR's content width, and resizes between 33% and 50%
  const aidaWidth = (width: number) => {
    const content = document.querySelector('.workspace')?.clientWidth ?? window.innerWidth;
    return Math.round(Math.min(content * 0.5, Math.max(content * 0.33, width)));
  };
  // The aida tab, in whichever pane holds it. Opening aida (its launcher) without one puts the tab in
  // the right pane; the tab's close control closes aida.
  const aidaOpen = Boolean(aidaState?.open);
  const aidaLocation: ActivityTabLocation | null = activities.includes('AiDA') ? 'center' : compare.activities.includes('AiDA') ? 'compare' : null;
  const aidaSelected = !showPatientList && (aidaLocation === 'center' ? activity === 'AiDA' : aidaLocation === 'compare' && showCompare && compare.active === 'AiDA');
  // aida in the right pane keeps that pane at 33–50% of the content width
  const aidaInCompare = aidaLocation === 'compare' && compare.active === 'AiDA' && aidaShown;
  useEffect(() => {
    if (!aidaOpen || !selectedId || showPatientList || aidaLocation) return;
    setShowCompare(true);
    setCompareByPatient((current) => {
      const pane = current[selectedId] ?? defaultCompare();
      return { ...current, [selectedId]: { ...pane, activities: [...pane.activities, 'AiDA'], active: 'AiDA', open: true, width: aidaWidth(0) } };
    });
  }, [aidaOpen, selectedId, showPatientList, aidaLocation]);
  // The launcher selects aida from inside the component: show its tab
  useEffect(() => {
    if (!aidaState?.selected || aidaSelected) return;
    if (aidaLocation === 'center') setActivity('AiDA');
    else if (aidaLocation === 'compare') {
      setShowCompare(true);
      updateCompare({ active: 'AiDA', open: true });
    }
  }, [aidaState?.selected]);
  // Selecting another tab hides aida, and selecting its tab shows it
  useEffect(() => {
    if (aida && aidaOpen && aidaState?.selected !== aidaSelected) aida.setActive(aidaSelected);
  }, [aidaSelected]);
  const closeAida = () => {
    aida?.close();
    if (aidaLocation === 'center') removeCenterTab('AiDA');
    else if (aidaLocation === 'compare') removeCompareTab('AiDA');
  };
  const closeCompare = () => {
    setShowCompare(false);
    updateCompare({ open: false });
  };
  const toggleDemo = () => {
    setDemo(!demo);
    if (!demo) setShowPatientList(true);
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
  // Any width from 120px up to leaving the center 120px, or 33–50% of the content while aida shows
  const resizeCompare = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = compare.width;
    const maxWidth = window.innerWidth - (centerRef.current?.getBoundingClientRect().left ?? 0) - 120;
    document.body.classList.add('dock-resizing');
    const move = (moveEvent: PointerEvent) => {
      const width = startWidth + startX - moveEvent.clientX;
      setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, width: aidaInCompare ? aidaWidth(width) : Math.min(maxWidth, Math.max(120, width)) } }));
    };
    const stop = () => {
      document.body.classList.remove('dock-resizing');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  };
  // Measured at dragstart, shown on the next tick: changing the page inside dragstart cancels the drag in Chrome
  const startDockDrag = (tab: Activity, source: ActivityTabLocation, subtab?: string) => {
    const content = centerRef.current?.getBoundingClientRect();
    const tabsBottom = centerTabsRef.current?.getBoundingClientRect().bottom;
    if (!content || tabsBottom === undefined) return;
    const center = { left: content.left, top: tabsBottom, width: content.width, height: content.bottom - tabsBottom };
    const compareRect = compareContentRef.current?.getBoundingClientRect();
    const compareBox = compareRect ? { left: compareRect.left, top: compareRect.top, width: compareRect.width, height: compareRect.height } : null;
    window.setTimeout(() => setDockDrag({ tab, source, subtab, center, compare: compareBox }), 0);
  };
  useEffect(() => {
    if (!dockDrag) return;
    const end = () => {
      setDockDrag(null);
      setDockZone(null);
    };
    window.addEventListener('dragend', end);
    return () => window.removeEventListener('dragend', end);
  }, [dockDrag]);
  // A sub-tab drag opens its activity at that sub-tab in the target pane, leaving the original open
  const dropTab = (to: ActivityTabLocation, index?: number) => {
    const drag = dockDrag;
    setDockDrag(null);
    setDockZone(null);
    if (!drag) return;
    if (drag.subtab) {
      if (to === 'compare') pinTab(drag.tab, drag.subtab);
      else if (drag.source === 'compare') openSource({ activity: drag.tab, subtab: drag.subtab });
      return;
    }
    moveTab(drag.tab, drag.source, to, index);
  };
  const zoneLocation = (zone: DockZone): ActivityTabLocation => (zone === 'right' ? 'compare' : 'center');

  return <div className={demoStep ? `hyperspace demo-mode demo-step-${demoStep}` : 'hyperspace'}>
    <header className="hyperspace-header"><div className="hyperspace-bars">
    <nav className="global-toolbar"><button className="ehr-menu-button" onClick={() => announce('The EHR menu is not available in the demo')}>EHR <ChevronDown size={12} /></button><button onClick={() => announce('Patient Lookup is not available in the demo')}><UserSearch size={14} /> Patient Lookup</button><button onClick={() => announce('My Tools is not available in the demo')}><Wrench size={13} /> My Tools <ChevronDown size={12} /></button><button onClick={() => announce('Remind Me is not available in the demo')}><Pin size={13} /> Remind Me</button><button onClick={() => announce('Reporting is not available in the demo')}><ChartColumn size={13} /> Reporting</button><span className="toolbar-spacer" /><button className={demo ? 'demo-toggle demo-toggle-on' : 'demo-toggle'} onClick={toggleDemo} aria-pressed={demo}><Presentation size={14} /> Demo</button><button onClick={() => void resetDemo()} disabled={resetting} aria-busy={resetting} title="Both patients back to their first stage, as seeded"><RotateCcw size={13} className={resetting ? 'spin-reverse' : undefined} /> {resetting ? 'Resetting…' : 'Reset'}</button><label className="stage-menu" title={openStage && !showPatientList ? "Moves this patient's chart to that point in their stay" : 'Open a patient to change their stage'}>Stage <select value={openStage && !showPatientList ? openStage.stage : ''} disabled={!openStage || showPatientList} onChange={(event) => void changeStage(Number(event.target.value))}>{openStage && !showPatientList ? openStage.stages.map((name, index) => <option key={name} value={index}>{index + 1} · {name}</option>) : <option value="">—</option>}</select></label><button aria-label="Downloads" onClick={() => announce('Downloads are not available in the demo')}><Download size={14} /></button><button aria-label="Refresh" onClick={() => announce('Refreshed')}><RefreshCw size={14} /></button><button aria-label="Tips" onClick={() => announce('Tips are not available in the demo')}><Lightbulb size={14} /></button><button onClick={() => announce('Printing is disabled in the demo')}><Printer size={14} /> Print <ChevronDown size={12} /></button><button onClick={() => announce('Secure is not available in the demo')}><Lock size={13} /> Secure</button><button onClick={() => announce('Demo logout is disabled')}><LogOut size={14} /> Log Out</button></nav>
    <div className="workspace-tabs"><button className="workspace-tab icon-tab" onClick={() => announce('Schedule is not available in the demo')} aria-label="Schedule" title="Schedule"><Calendar size={15} /></button><button className={showPatientList ? 'workspace-tab icon-tab selected-workspace' : 'workspace-tab icon-tab'} onClick={() => setShowPatientList(true)} aria-label="Patient Lists" title="Patient Lists"><List size={15} /></button><button className="workspace-tab icon-tab" onClick={() => announce('Unit Manager is not available in the demo')} aria-label="Unit Manager" title="Unit Manager"><AppWindow size={15} /></button><button className="workspace-tab icon-tab" onClick={() => announce('Handoff is not available in the demo')} aria-label="Handoff" title="Handoff"><IdCard size={15} /></button>{openPatientIds.map((id) => { const patient = patients.find((item) => item.id === id); const stage = patientStages.find((item) => item.patientId === id); return patient ? <button key={id} className={id === selectedId && !showPatientList ? 'workspace-tab patient-tab selected-workspace' : 'workspace-tab patient-tab'} onClick={() => openChart(id)} title={stage ? `Stage ${stage.stage + 1} · ${stage.stages[stage.stage]}` : undefined}><span><Stethoscope size={13} /> {patientName(patient)}{stage && <span className="tab-stage">Stage {stage.stage + 1}</span>}</span> <span className="workspace-tab-close" onClick={(event) => { event.stopPropagation(); closePatient(id); }}><X size={12} /></span></button> : null; })}<span className="toolbar-spacer" />{chart && !showPatientList && <AidaSlot node={aidaNodes.launcher} className="aida-launcher" />}<button className="status-pill" onClick={() => announce('Results inbox is not available in the demo')} aria-label="Results"><FlaskConical size={13} /> 1</button><button className="status-pill" onClick={() => announce('Chart Completion is not available in the demo')}>Chart Completion <strong>2</strong></button><button className="status-pill" onClick={() => announce('Bed board is not available in the demo')} aria-label="Bed board"><BedSingle size={13} /> 4</button><button className="status-pill" onClick={() => announce('In Basket is not available in the demo')} aria-label="In Basket"><Inbox size={13} /> 24</button><button className="status-pill" onClick={() => announce('Messages are not available in the demo')} aria-label="Messages"><MessageSquare size={13} /></button><button className="status-pill" onClick={() => announce('Notifications are not available in the demo')} aria-label="Notifications"><Bell size={13} /></button><span className="product-label">Inpatient Nursing</span></div>
    </div><button className="user-avatar" onClick={() => announce('Alex Rivera, RN')} aria-label="Alex Rivera, RN" title="Alex Rivera, RN">AR</button></header>
    {notice && <Toast message={notice} />}
    {demoStep && <DemoGuide step={demoStep} onBack={demoStep === 'chart' ? () => setShowPatientList(true) : demoStep === 'sidebar' ? closeCompare : undefined} onNext={demoStep === 'chart' ? openSidebar : undefined} onExit={() => setDemo(false)} />}
    <main className="workspace">{showPatientList ? <>{listStoryboardOpen && <MyListsStoryboard lists={lists} patients={patients} listId={listId} selectedId={selectedId} onList={setListId} onSelect={openChart} />}<PatientList title={lists.find((item) => item.id === listId)?.name ?? 'My Patients'} patients={listPatients} selectedId={selectedId} onSelect={openChart} onAction={announce} onCharts={(loaded) => loaded.forEach((item) => charts.current.set(item.patient.id, item))} /></> : chart ? <>{storyboard.open ? <Storyboard chart={chart} practitioners={practitioners} /> : <div className="storyboard-placeholder" />}<section className="patient-content" ref={centerRef}>
      <div className="activity-tabs" ref={centerTabsRef}><TabStrip dragging={Boolean(dockDrag)} onDropAt={(index) => dropTab('center', index)}>{activities.map((item) => <ActivityTabButton key={item} activity={item} selected={activity === item} onDragStart={() => startDockDrag(item, 'center')} onSelect={() => { if (item === 'AiDA') aida?.setActive(true); if (demo && item === 'Summary') showSummary(); else if (demo && item === 'Navigators') showDischarge(); else setActivity(item); }} onContextMenu={(event) => { event.preventDefault(); moveTab(item, 'center', 'compare'); }} {...(item === 'AiDA' ? { onClose: closeAida, updated: Boolean(aidaState?.updated) && !aidaSelected } : {})} />)}</TabStrip><button className="tab-add-button" onClick={() => setPickerLocation('center')} aria-label="Add center window"><Plus size={18} /></button></div>
      {activities.length === 0 ? <EmptyState icon={<Plus size={28} />} title="No windows open" detail="Use the plus button to add one, or drag a tab here." /> : activity === 'AiDA' ? <div className="aida-center"><AidaSlot node={aidaNodes.panel} className="aida-panel" /></div> : <ChartActivity key={sourceJump?.activity === activity ? `source-${sourceJump.count}` : 'center'} activity={activity} initialSubtab={sourceJump?.activity === activity ? sourceJump.subtab : undefined} initialRecordId={sourceJump?.activity === activity ? sourceJump.recordId : undefined} chart={chart} onToggleTask={toggleTask} practitioners={practitioners} onPin={pinTab} onClose={() => removeCenterTab(activity)} onOpenSource={openSource} onSubtabChange={(subtab) => { centerSubtabs.current[activity] = subtab; setCenterSubtab(subtab); }} onSubtabDragStart={(subtab) => startDockDrag(activity, 'center', subtab)} />}
    </section>{showCompare && <aside className="compare-pane" style={{ width: aidaInCompare ? aidaWidth(compare.width) : compare.width }}><div className="compare-resize-handle" onPointerDown={resizeCompare} role="separator" aria-label="Resize compare pane" /><div className="activity-tabs compare-tabs"><TabStrip arrows={false} dragging={Boolean(dockDrag)} onDropAt={(index) => dropTab('compare', index)}>{compare.activities.map((item) => <ActivityTabButton key={item} activity={item} selected={compare.active === item} onDragStart={() => startDockDrag(item, 'compare')} onSelect={() => { if (item === 'AiDA') aida?.setActive(true); setCompareByPatient((current) => ({ ...current, [selectedId]: { ...compare, active: item } })); }} {...(item === 'AiDA' ? { onClose: closeAida, updated: Boolean(aidaState?.updated) && !aidaSelected } : {})} />)}</TabStrip></div><div className={compare.active === 'AiDA' ? 'compare-content compare-content-aida' : 'compare-content'} ref={compareContentRef}>{compare.active === 'AiDA' ? <AidaSlot node={aidaNodes.panel} className="aida-panel" /> : chart && compare.active ? <ChartActivity activity={compare.active} chart={chart} onToggleTask={toggleTask} practitioners={practitioners} onPin={pinTab} onClose={() => removeCompareTab(compare.active as Activity)} initialSubtab={compare.activeSubtabs[compare.active]} compact onOpenSource={openSource} onSubtabDragStart={(subtab) => startDockDrag(compare.active as Activity, 'compare', subtab)} /> : <EmptyState icon={<Plus size={28} />} title="Empty compare pane" detail="Use the plus button to add a tab." />}</div></aside>}</> : null}</main>
    {showPatientList && <button className={listStoryboardOpen ? 'storyboard-pull-tab pull-open' : 'storyboard-pull-tab'} onClick={() => setListStoryboardOpen(!listStoryboardOpen)} aria-label={listStoryboardOpen ? 'Close My Lists sidebar' : 'Open My Lists sidebar'}>{listStoryboardOpen ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}</button>}
    {chart && !showPatientList && <><button className={storyboard.open ? 'storyboard-pull-tab pull-open' : 'storyboard-pull-tab'} onClick={() => setStoryboardByPatient((current) => ({ ...current, [selectedId]: { ...storyboard, open: !storyboard.open } }))} aria-label={storyboard.open ? 'Close patient information sidebar' : 'Open patient information sidebar'}>{storyboard.open ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}</button>
    <button className={showCompare ? 'compare-pull-tab pull-open' : 'compare-pull-tab'} style={{ right: showCompare ? compare.width : 0 }} onClick={() => { const open = !showCompare; setShowCompare(open); updateCompare({ open }); }} onDragOver={(event) => { if (dockDrag) event.preventDefault(); }} onDrop={(event) => { event.preventDefault(); dropTab('compare'); }} aria-label={showCompare ? 'Close compare pane' : 'Open compare pane'}>{showCompare ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}</button></>}
    {dockDrag && <DockOverlay center={dockDrag.center} compare={showCompare ? dockDrag.compare : null} previewWidth={compare.width} zone={dockZone} isNoop={(zone) => zoneLocation(zone) === dockDrag.source} onZone={setDockZone} onDrop={(zone) => dropTab(zoneLocation(zone))} />}
    {pickerLocation && <WindowPicker location={pickerLocation} activities={pickerLocation === 'center' ? activities : compare.activities} allActivities={allActivities} onAdd={pickerLocation === 'center' ? addCenterTab : addCompareTab} onClose={() => setPickerLocation(null)} />}
  </div>;
}

// My Lists: one folder per patient list; picking a list fills the table, picking a patient opens the chart
function MyListsStoryboard({ lists, patients, listId, selectedId, onList, onSelect }: { lists: PatientListData[]; patients: Patient[]; listId: string; selectedId: string; onList: (id: string) => void; onSelect: (id: string) => void }) {
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const toggle = (id: string) => setCollapsed((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  return <aside className="storyboard list-storyboard"><h2>My Lists</h2>{lists.map((list) => {
    const open = !collapsed.includes(list.id);
    return <div key={list.id}>
      <button className={`list-tree-item ${listId === list.id ? 'list-tree-current' : ''}`} onClick={() => { onList(list.id); if (!open || listId === list.id) toggle(list.id); }} aria-expanded={open}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}<List size={14} /> {list.name}</button>
      {open && list.patientIds.flatMap((id) => patients.filter((patient) => patient.id === id)).map((patient) => <button key={patient.id} className={`list-tree-item list-tree-patient ${selectedId === patient.id ? 'list-tree-selected' : ''}`} onClick={() => onSelect(patient.id)}><User size={14} /> {patientName(patient)}</button>)}
    </div>;
  })}</aside>;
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

function PatientList({ title, patients, selectedId, onSelect, onAction, onCharts }: { title: string; patients: Patient[]; selectedId: string; onSelect: (id: string) => void; onAction: (message: string) => void; onCharts?: (charts: PatientChart[]) => void }) {
  const [filter, setFilter] = useState('');
  const [charts, setCharts] = useState<PatientChart[]>([]);
  const [practitioners, setPractitioners] = useState<Map<string, Practitioner>>(new Map());
  const [refreshCount, setRefreshCount] = useState(0);
  // Reloaded when the list's patients change, not on every render of the page (the list arrives as a
  // new array each time), which made a failed load repeat endlessly
  const patientIds = patients.map((patient) => patient.id).join(',');
  useEffect(() => {
    void Promise.all([
      fetchJson<Practitioner[]>('/api/ehr/practitioners', { headers: ehrFetchHeaders() }),
      Promise.all(patients.map((patient) => fetchJson<PatientChart>(`/api/ehr/patients/${patient.id}`, { headers: ehrFetchHeaders() }))),
    ]).then(([items, loaded]) => {
      setPractitioners(new Map(items.map((item) => [item.id, item])));
      setCharts(loaded);
      onCharts?.(loaded);
    }).catch((error: Error) => onAction(`Unable to load patient list: ${error.message}`));
  }, [patientIds, refreshCount]);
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
  return <section className="patient-list"><div className="list-header"><h1>{title}</h1><span className="list-count">{patients.length} {patients.length === 1 ? 'Patient' : 'Patients'}</span><span className="toolbar-spacer" /><span className="list-refreshed">Refreshed just now</span><button className="list-refresh" onClick={() => setRefreshCount(refreshCount + 1)} aria-label="Refresh patient list" title="Refresh"><RefreshCw size={14} /></button><input placeholder="Search patients" value={filter} onChange={(event) => setFilter(event.target.value)} /></div><div className="list-table"><table style={{ minWidth: Object.values(widths).reduce((total, width) => total + width, 0) }}><colgroup>{listColumns.map((column) => <col key={column.label} style={{ width: widths[column.label] }} />)}<col /></colgroup><thead><tr>{listColumns.map((column) => <th key={column.label} aria-sort={sort.label === column.label ? (sort.ascending ? 'ascending' : 'descending') : 'none'}><button className="list-sort" onClick={() => toggleSort(column.label)}>{sort.label === column.label && (sort.ascending ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}{column.label}</button><span className="list-resize-handle" onPointerDown={(event) => resizeColumn(event, column.label)} role="separator" aria-label={`Resize ${column.label} column`} /></th>)}<th /></tr></thead><tbody>{visibleCharts.map((chart) => <tr key={chart.patient.id} className={selectedId === chart.patient.id ? 'row-selected' : ''} tabIndex={0} onClick={() => onSelect(chart.patient.id)} onKeyDown={(event) => { if (event.key === 'Enter') onSelect(chart.patient.id); }}>{listColumns.map((column) => <td key={column.label}>{column.value(chart, practitioners)}</td>)}<td /></tr>)}</tbody></table></div></section>;
}

function Storyboard({ chart, practitioners }: { chart: PatientChart; practitioners: Map<string, string> }) {
  const { patient, encounter, observations, medications } = chart;
  const { profile } = patient;
  const age = ageOf(patient);
  const sexLabel = { F: 'Female', M: 'Male', X: 'Other' }[patient.sex];
  const shortDate = (value: string) => new Date(value).toLocaleDateString();
  // Days since admission, counted to the chart's "now" so the demo stages read right on any day
  const admittedDays = encounter ? Math.floor((chartNow(chart) - new Date(encounter.startedAt).getTime()) / 86_400_000) + 1 : 0;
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

type ActivityProps = { activity: Activity; chart: PatientChart; onToggleTask: (task: Task) => void; practitioners: Map<string, string>; onPin?: (activity: Activity, subtab?: string) => void; initialSubtab?: string; initialRecordId?: string; compact?: boolean; onOpenSource: (location: NurseContext, recordId?: string) => void };

// One activity as a page: toolbar, sub-tabs and content share the page background.
function ChartActivity({ onClose, onSubtabChange, onSubtabDragStart, ...props }: ActivityProps & { onClose: () => void; onSubtabChange?: (subtab: string) => void; onSubtabDragStart?: (subtab: string) => void }) {
  const { activity, initialSubtab } = props;
  const [selectedSubtab, setSelectedSubtab] = useState(initialSubtab ?? activitySubTabs[activity]?.[0] ?? '');
  useEffect(() => setSelectedSubtab(initialSubtab ?? activitySubTabs[activity]?.[0] ?? ''), [activity, initialSubtab]);
  useEffect(() => onSubtabChange?.(selectedSubtab), [selectedSubtab, onSubtabChange]);
  return <ActivityPage title={activity} onClose={onClose} subtabs={<ActivitySubTabs activity={activity} selected={selectedSubtab} onChange={setSelectedSubtab} onDragStart={onSubtabDragStart} />}>
    <ActivityBody {...props} selectedSubtab={selectedSubtab} onSubtab={setSelectedSubtab} />
  </ActivityPage>;
}

const activityViews: Partial<Record<Activity, (props: ViewProps) => React.ReactNode>> = {
  Summary, 'Chart Review': ChartReview, Results, Notes, Orders, 'Intake/Output': IntakeOutput, Navigators, Teams, History, Flowsheets, MAR: Mar, 'Sidebar Summary': SidebarSummary,
};
// These lay out their own panels on the page background; the rest sit in one full-width panel
const boardActivities: Activity[] = ['Summary', 'Sidebar Summary'];

function ActivityBody({ activity, chart, onToggleTask, practitioners, onPin, compact = false, selectedSubtab, onSubtab, initialRecordId, onOpenSource }: ActivityProps & { selectedSubtab: string; onSubtab: (subtab: string) => void }) {
  const View = activityViews[activity];
  // Keyed by patient so per-view state (selected row, filters) resets when the chart changes
  if (View) {
    const view = <View key={chart.patient.id} chart={chart} practitioners={practitioners} subtab={selectedSubtab} recordId={initialRecordId} compact={compact} onToggleTask={onToggleTask} onSubtab={onSubtab} onOpen={(target, subtab) => onOpenSource({ activity: target, subtab: subtab ?? null })} />;
    return boardActivities.includes(activity) ? view : <TabbedPanel>{view}</TabbedPanel>;
  }
  return <Panel title={activity}><div className="placeholder-activity"><span><LayoutGrid size={32} /></span><h2>{activity}</h2><p>No records available for this activity.</p>{onPin && <button onClick={() => onPin(activity)}>Pin to compare</button>}</div></Panel>;
}
