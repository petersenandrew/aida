export type Activity = 'Summary' | 'Chart Review' | 'Results Review' | 'Flowsheets' | 'MAR' | 'Orders' | 'Notes' | 'Synopsis' | 'Demographics' | 'Navigators';

export type ActivityTab = {
  label: Activity;
  key: string;
  color: string;
  icon: string;
};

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
  { label: 'Summary', key: 'summary', color: 'teal', icon: '⌂' },
  { label: 'Chart Review', key: 'chart-review', color: 'blue', icon: '▤' },
  { label: 'Results Review', key: 'results-review', color: 'purple', icon: '⌁' },
  { label: 'Flowsheets', key: 'flowsheets', color: 'orange', icon: '▥' },
  { label: 'MAR', key: 'mar', color: 'red', icon: '▣' },
  { label: 'Orders', key: 'orders', color: 'green', icon: '✚' },
  { label: 'Notes', key: 'notes', color: 'gold', icon: '✎' },
  { label: 'Synopsis', key: 'synopsis', color: 'indigo', icon: '◉' },
  { label: 'Demographics', key: 'demographics', color: 'slate', icon: '♙' },
  { label: 'Navigators', key: 'navigators', color: 'pink', icon: '☷' },
];

export const defaultActivities: Activity[] = activityTabs.map((tab) => tab.label);

export function getActivityTab(activity: Activity) {
  return activityTabs.find((tab) => tab.label === activity) ?? activityTabs[0];
}
