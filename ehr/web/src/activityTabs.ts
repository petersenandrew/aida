import { ClipboardCheck, ClipboardList, Compass, Droplets, FlaskConical, History, House, PenLine, Pill, Sparkles, Table, UserRound, Users, type LucideIcon } from 'lucide-react';
import type { TabColor } from '@app/ui';

// 'AiDA' is the AI sidebar's tab: it moves and reorders like the others, and shows the sidebar's panel
export type Activity = 'Summary' | 'Chart Review' | 'Results' | 'Notes' | 'Orders' | 'Intake/Output' | 'Navigators' | 'Teams' | 'History' | 'Flowsheets' | 'MAR' | 'Sidebar Summary' | 'AiDA';

export type ActivityTab = {
  label: Activity;
  key: string;
  color: TabColor;
  icon: LucideIcon;
  defaultHome: ActivityTabLocation;
};
export type ActivityTabLocation = 'center' | 'compare';

// Sub-tabs follow the Epic inpatient nursing build in the reference screenshots. Provider-only
// reports (Summary: ICU, Endo, ID, Anticoag…; Orders: TPN Reorder; Navigators: Quick Procedure,
// Enhanced Documentation) are left out.
export const activitySubTabs: Partial<Record<Activity, string[]>> = {
  Summary: ['Index', 'Overview', 'SBAR Kardex', 'Medical/Surgical History', 'Flowsheet Overview', 'Event Log', 'Intake/Output', 'Given Medications'],
  'Chart Review': ['Encounters', 'Notes', 'Labs', 'Imaging', 'Procedures', 'LDAs', 'Referrals', 'ECG', 'Other Orders', 'Meds', 'Episodes', 'Letters', 'Misc Reports', 'Media'],
  Results: ['All Results', 'Labs', 'Micro', 'Imaging', 'Cardiology', 'Pathology', 'Graph'],
  Notes: ['All Notes', 'H&P', 'Progress', 'Nursing', 'Procedures', 'Consults', 'TRNS/DC Sum', 'Allied Health', 'ED Notes', 'Care Plan', 'ACP', 'Incomplete'],
  Orders: ['Active', 'Signed & Held', 'Home Meds', 'Cosign/Second Sign', 'Order Review'],
  'Intake/Output': ['Table', 'Graph', 'Cumulative', 'I/O Flowsheet'],
  Navigators: ['Admission', 'Transfer', 'Discharge', 'Inpatient Hospice'],
  Teams: ['Treatment Team', 'Care Team'],
  History: ['Medical', 'Surgical', 'Family', 'Substance & Sexual Activity', 'Socioeconomic', 'Social Documentation'],
  Flowsheets: ['Vitals', 'Shift Assessment', 'Intake/Output', 'LDA', 'Pain', 'Safety', 'ADLs', 'Education'],
  MAR: ['Scheduled', 'Continuous', 'PRN', 'Completed'],
};

export const activityTabs: ActivityTab[] = [
  { label: 'Summary', key: 'summary', color: 'teal', icon: House, defaultHome: 'center' },
  { label: 'Chart Review', key: 'chart-review', color: 'blue', icon: ClipboardList, defaultHome: 'center' },
  { label: 'Results', key: 'results', color: 'purple', icon: FlaskConical, defaultHome: 'center' },
  { label: 'Notes', key: 'notes', color: 'pink', icon: PenLine, defaultHome: 'center' },
  // Screenshot build: Navigators right after Notes, so it shows without scrolling the tab row
  { label: 'Navigators', key: 'navigators', color: 'indigo', icon: Compass, defaultHome: 'center' },
  { label: 'Orders', key: 'orders', color: 'red', icon: ClipboardCheck, defaultHome: 'center' },
  { label: 'Intake/Output', key: 'intake-output', color: 'green', icon: Droplets, defaultHome: 'center' },
  { label: 'Teams', key: 'teams', color: 'orange', icon: Users, defaultHome: 'center' },
  { label: 'History', key: 'history', color: 'gold', icon: History, defaultHome: 'center' },
  { label: 'Flowsheets', key: 'flowsheets', color: 'slate', icon: Table, defaultHome: 'center' },
  { label: 'MAR', key: 'mar', color: 'teal', icon: Pill, defaultHome: 'center' },
  { label: 'Sidebar Summary', key: 'sidebar-summary', color: 'indigo', icon: UserRound, defaultHome: 'compare' },
  { label: 'AiDA', key: 'aida', color: 'purple', icon: Sparkles, defaultHome: 'compare' },
];

export const defaultActivities: Activity[] = activityTabs.filter((tab) => tab.defaultHome === 'center').map((tab) => tab.label);
// The compare pane starts with Sidebar Summary; the AI sidebar's tab joins it from its launcher
export const defaultCompareActivities: Activity[] = ['Sidebar Summary'];
export const allActivities: Activity[] = activityTabs.map((tab) => tab.label);

export function getActivityTab(activity: Activity) {
  return activityTabs.find((tab) => tab.label === activity) ?? activityTabs[0];
}
