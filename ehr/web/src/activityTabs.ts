import { Activity as ActivityIcon, ClipboardCheck, ClipboardList, Compass, Eye, House, PenLine, Pill, Sparkles, Table, User, type LucideIcon } from 'lucide-react';
import type { TabColor } from '@app/ui';

export type Activity = 'Summary' | 'Chart Review' | 'Results Review' | 'Flowsheets' | 'MAR' | 'Orders' | 'Notes' | 'Synopsis' | 'Demographics' | 'Navigators' | 'Sidebar';

export type ActivityTab = {
  label: Activity;
  key: string;
  color: TabColor;
  icon: LucideIcon;
  defaultHome: ActivityTabLocation;
};
export type ActivityTabLocation = 'center' | 'compare';
export type ActivityTabDragPayload = { tab: Activity; source: ActivityTabLocation };

export const activitySubTabs: Partial<Record<Activity, string[]>> = {
  'Chart Review': ['Encounters', 'Notes', 'Labs', 'Micro', 'Imaging', 'Cardiology', 'Procedures', 'Surgeries', 'Meds', 'Media', 'Consents', 'Other Orders', 'LDAs', 'Episodes', 'Bookmarks'],
  'Results Review': ['All Results', 'Labs', 'Imaging', 'EKG', 'Graph Components'],
  Flowsheets: ['Vitals', 'I&O', 'Assessments', 'LDAs'],
  MAR: ['Scheduled', 'Continuous', 'PRN', 'Completed'],
  Orders: ['Orders', 'Cosign', 'Sign Orders', 'Order Review', 'Signed & Held'],
  Notes: ['All Notes', 'H&P', 'Progress', 'Consult', 'Procedures'],
  Navigators: ['Admission Navigator', 'Rounding Navigator', 'Transfer Navigator', 'Discharge Navigator'],
};

export const activityTabs: ActivityTab[] = [
  { label: 'Summary', key: 'summary', color: 'teal', icon: House, defaultHome: 'center' },
  { label: 'Chart Review', key: 'chart-review', color: 'blue', icon: ClipboardList, defaultHome: 'center' },
  { label: 'Results Review', key: 'results-review', color: 'purple', icon: ActivityIcon, defaultHome: 'center' },
  { label: 'Flowsheets', key: 'flowsheets', color: 'orange', icon: Table, defaultHome: 'center' },
  { label: 'MAR', key: 'mar', color: 'red', icon: Pill, defaultHome: 'center' },
  { label: 'Orders', key: 'orders', color: 'green', icon: ClipboardCheck, defaultHome: 'center' },
  { label: 'Notes', key: 'notes', color: 'gold', icon: PenLine, defaultHome: 'center' },
  { label: 'Synopsis', key: 'synopsis', color: 'indigo', icon: Eye, defaultHome: 'center' },
  { label: 'Demographics', key: 'demographics', color: 'slate', icon: User, defaultHome: 'center' },
  { label: 'Navigators', key: 'navigators', color: 'pink', icon: Compass, defaultHome: 'center' },
  { label: 'Sidebar', key: 'sidebar-tool', color: 'slate', icon: Sparkles, defaultHome: 'compare' },
];

export const defaultActivities: Activity[] = activityTabs.filter((tab) => tab.defaultHome === 'center').map((tab) => tab.label);
// The compare pane starts empty; the Sidebar only appears when its launcher button is clicked
export const defaultCompareActivities: Activity[] = [];
export const allActivities: Activity[] = activityTabs.map((tab) => tab.label);

export function getActivityTab(activity: Activity) {
  return activityTabs.find((tab) => tab.label === activity) ?? activityTabs[0];
}
