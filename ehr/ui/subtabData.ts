import type { PatientChart } from '../api/repo';

export type SubtabRecord = {
  id: string;
  primary: string;
  secondary: string;
  detail: string;
  status: string;
  date: string;
};

const formatDate = (value: string) => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export function getSubtabRecords(chart: PatientChart, tab: string): SubtabRecord[] {
  const normalized = tab.toLowerCase();
  if (normalized === 'labs' || normalized === 'micro' || normalized === 'all results' || normalized === 'ekg' || normalized === 'graph components') {
    return chart.observations.filter((item) => normalized === 'all results' || item.category === 'laboratory' || normalized === 'graph components').map((item) => ({
      id: item.id,
      primary: item.code.display,
      secondary: item.category === 'laboratory' ? 'Laboratory result' : 'Diagnostic result',
      detail: `${item.value} ${item.unit} (reference ${item.referenceRange.low}-${item.referenceRange.high})`,
      status: item.value < item.referenceRange.low || item.value > item.referenceRange.high ? 'Abnormal' : 'Final',
      date: formatDate(item.effectiveAt),
    }));
  }
  if (normalized === 'imaging' || normalized === 'cardiology') {
    return chart.notes.map((note) => ({
      id: `${tab}-${note.id}`,
      primary: `${tab} report`,
      secondary: note.type,
      detail: note.text,
      status: 'Final',
      date: formatDate(note.createdAt),
    }));
  }
  if (normalized === 'procedures' || normalized === 'surgeries' || normalized === 'episodes' || normalized === 'encounters') {
    return (chart.encounter ? [chart.encounter] : []).map((encounter) => ({
      id: `${tab}-${encounter.id}`,
      primary: normalized === 'encounters' ? encounter.type : `${tab} record`,
      secondary: encounter.room,
      detail: `Patient-specific ${tab.toLowerCase()} record`,
      status: encounter.status,
      date: formatDate(encounter.startedAt),
    }));
  }
  if (normalized === 'meds' || normalized === 'medications' || normalized === 'orders' || normalized === 'signed & held') {
    return chart.medications.map((medication) => ({
      id: `${tab}-${medication.id}`,
      primary: medication.display,
      secondary: `${medication.dose} · ${medication.route}`,
      detail: `${tab} medication activity`,
      status: medication.status,
      date: 'Current admission',
    }));
  }
  if (normalized === 'notes' || normalized === 'h&p' || normalized === 'progress' || normalized === 'consult' || normalized === 'media' || normalized === 'bookmarks') {
    return chart.notes.map((note) => ({
      id: `${tab}-${note.id}`,
      primary: normalized === 'media' ? `${note.type} attachment` : note.type,
      secondary: note.authorId,
      detail: note.text,
      status: normalized === 'bookmarks' ? 'Bookmarked' : 'Signed',
      date: formatDate(note.createdAt),
    }));
  }
  if (normalized === 'consents' || normalized === 'ldas' || normalized === 'other orders' || normalized === 'i&o' || normalized === 'assessments' || normalized === 'vitals' || normalized === 'continuous' || normalized === 'prn' || normalized === 'completed') {
    return [...chart.conditions, ...chart.tasks].map((item) => ({
      id: `${tab}-${item.id}`,
      primary: 'display' in item ? item.display : item.label,
      secondary: tab,
      detail: 'status' in item ? item.status : item.completed ? 'Complete' : 'Pending',
      status: 'status' in item ? item.status : item.completed ? 'Complete' : 'Pending',
      date: 'Current admission',
    }));
  }
  return chart.notes.map((note) => ({
    id: `${tab}-${note.id}`,
    primary: `${tab} record`,
    secondary: note.type,
    detail: note.text,
    status: 'Available',
    date: formatDate(note.createdAt),
  }));
}
