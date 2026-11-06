import type { NurseContext } from '@app/contracts';
import type { ModuleIntent, StageAssessment } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import { topicScore, workflowOf, type Topic } from './research';
import type { PatientSnapshot } from './snapshot';

// Rule-built modules: the sidebar without a model. The model normally generates every module
// (composeView.ts); these build a usable view from the chart alone when the compose model is
// "stub" or fails. They are ranked with the same research ratings the model is briefed with.

export type ModuleContext = {
  snapshot: PatientSnapshot;
  stage: StageAssessment;
  context: NurseContext;
  // Problems worth logging, such as a quote the model didn't copy word for word
  warnings: string[];
};

// Where a module is about the page. Without a subtab it's primary on every sub-tab of the activity.
type Page = { activity: string; subtab?: string };

// "act" when something needs doing now, "changed" when it's new since yesterday
type Attention = 'act' | 'changed' | null;

type RuleModule = {
  id: string;
  title: string;
  // A half-width square tile with one answer, or a full-width card
  size: 'tile' | 'wide';
  // What the module answers; becomes its "about"
  description: string;
  // The co-design topics it answers, which set how much it matters per workflow and stage
  topics: Topic[];
  pages: Page[] | 'all';
  attention?: (ctx: ModuleContext) => Attention;
  // The component, or null when there's nothing to show
  build: (ctx: ModuleContext) => UiComponent | null;
};

// "2026-10-18T10:30:00" -> "10/18 10:30"
const shortTime = (time: string) => `${time.slice(5, 10).replace('-', '/')} ${time.slice(11, 16)}`;
const dayOf = (time: string) => time.slice(5, 10).replace('-', '/');
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const clip = (text: string, length: number) => (text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text);
// "today 10:15" for "now"'s day, otherwise the date and time
const when = ({ snapshot }: ModuleContext, time: string) => (time.slice(0, 10) === snapshot.asOf.slice(0, 10) ? `today ${time.slice(11, 16)}` : shortTime(time));
// Charted in the 24 hours before "now"
const isNew = ({ snapshot }: ModuleContext, time: string | null | undefined) => Boolean(time && snapshot.detail.since && time >= snapshot.detail.since);

type Of<K extends UiComponent['type']> = Extract<UiComponent, { type: K }>;
type ListType = 'fields' | 'checklist' | 'alerts' | 'timeline' | 'metrics' | 'noteExcerpt' | 'bullets';
// A list component, or null when the list is empty. The module id is filled in by renderModule.
function list<K extends ListType>(type: K, title: string, items: Of<K>['items']): UiComponent | null {
  return items.length ? ({ type, module: '', title, items } as unknown as UiComponent) : null;
}
function tile(title: string, value: string, tone: Of<'stat'>['tone'], sources: string[], caption?: string, changed?: boolean): UiComponent {
  return { type: 'stat', module: '', about: '', title, value, caption, tone, changed: changed || undefined, sources };
}

type Series = PatientSnapshot['detail']['labHistory'][number];
const severityRank = { high: 0, medium: 1, low: 2 } as const;
const vitalOf = ({ snapshot }: ModuleContext, display: string) => snapshot.latestVitals.find((item) => item.display === display);
const seriesOf = ({ snapshot }: ModuleContext, display: string) => snapshot.detail.vitalHistory.find((item) => item.display === display);
const latestPoint = (series: Series) => series.points[series.points.length - 1];
const outOfRange = (series: Series, value: number) => value < series.low || value > series.high;
const trendVitals = ['Heart rate', 'Systolic BP', 'Respiratory rate', 'SpO2', 'Temperature', 'Pain score'];
const trendPoints = 12;

function trendSeries(history: PatientSnapshot['detail']['labHistory']) {
  return history.filter((series) => series.points.length >= 2).map((series) => {
    const points = series.points.slice(-trendPoints);
    return { label: series.display, unit: series.unit, low: series.low, high: series.high, points: points.map(({ at, value }) => ({ at, value })), sources: points.map((point) => point.id) };
  });
}

const lastAdministration = ({ snapshot }: ModuleContext, medicationId: string) => snapshot.detail.administrations.filter((item) => item.medicationId === medicationId && item.status !== 'due').at(-1);

// Safety concerns found by rules; the safety module's fallback and the model's input
function safetyConcerns(ctx: ModuleContext) {
  const { snapshot } = ctx;
  const concerns: { text: string; severity: 'high' | 'medium' | 'low'; sources: string[] }[] = [
    ...snapshot.latestVitals.filter((item) => item.abnormal).map((item) => ({ text: `${item.display} ${item.value} ${item.unit}`, severity: 'high' as const, sources: [item.id] })),
    ...snapshot.detail.administrations.filter((item) => item.overdue).map((item) => ({ text: `Overdue: ${item.medication} ${item.dose} (due ${shortTime(item.scheduledAt)})`, severity: 'high' as const, sources: [item.id] })),
    ...snapshot.detail.openWorklist.filter((item) => item.kind === 'panic-result').map((item) => ({ text: `Panic result: ${item.label}`, severity: 'high' as const, sources: [item.id] })),
    ...snapshot.detail.labHistory.filter((series) => outOfRange(series, latestPoint(series).value)).map((series) => ({ text: `${series.display} ${latestPoint(series).value} ${series.unit}`, severity: 'medium' as const, sources: [latestPoint(series).id] })),
    ...snapshot.activeMedications.filter((item) => item.kind === 'continuous').map((item) => ({ text: `Running: ${item.display} ${item.dose}`, severity: 'medium' as const, sources: [item.id] })),
    ...snapshot.patient.allergies.filter((item) => !/no known/i.test(item)).map((item) => ({ text: `Allergy: ${item}`, severity: 'medium' as const, sources: [snapshot.patient.id] })),
    ...(snapshot.patient.isolation && snapshot.patient.isolation !== 'None' ? [{ text: `Isolation: ${snapshot.patient.isolation}`, severity: 'medium' as const, sources: [snapshot.patient.id] }] : []),
  ];
  return concerns.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
}

// Discharge facts several modules share
const dischargeOrder = ({ snapshot }: ModuleContext) => snapshot.detail.orders.find((item) => /discharge patient/i.test(item.display) && item.status === 'active');
const dispositionOf = (detail: string) => detail.match(/Disposition:\s*([^·]+)/i)?.[1].trim();
const targetDate = ({ snapshot }: ModuleContext) => snapshot.patient.expectedDischarge.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
// The asOf day as "MM/DD/YYYY" pieces compared by value, so a target in the past can be flagged
const targetPassed = (ctx: ModuleContext) => {
  const date = targetDate(ctx);
  if (!date) return false;
  return `${date[3]}-${date[1].padStart(2, '0')}-${date[2].padStart(2, '0')}` < ctx.snapshot.asOf.slice(0, 10);
};
const hasDischargeWork = (ctx: ModuleContext) => ctx.snapshot.tasks.length > 0 || Boolean(dischargeOrder(ctx));

// Epic's discharge milestones, which P_01 checks first ("zero of five milestones"), worked out from
// the discharge order and the checklist
function milestones(ctx: ModuleContext) {
  const { snapshot } = ctx;
  const order = dischargeOrder(ctx);
  const avs = /after[- ]visit summary|\bAVS\b/i;
  const tasks = (pattern: RegExp) => snapshot.tasks.filter((item) => pattern.test(item.label));
  const fromTasks = (label: string, found: PatientSnapshot['tasks']) => ({ label, done: found.length > 0 && found.every((item) => item.completed), sources: found.map((item) => item.id) });
  return [
    { label: 'Discharge order', done: Boolean(order), sources: order ? [order.id] : snapshot.encounter ? [snapshot.encounter.id] : [] },
    fromTasks('Med rec', tasks(/reconcil/i)),
    fromTasks('Education', tasks(/teach-back|teaching|demonstration|education/i).filter((item) => !avs.test(item.label))),
    fromTasks('Transportation', tasks(/transport/i)),
    fromTasks('AVS', tasks(avs)),
  ];
}

// Everything charted since yesterday, worst first: what P_02 asks at the start of a shift ("I had
// this patient yesterday. What has changed?") and P_01's "what changed from day to day"
type Change = { at: string; text: string; tone: 'info' | 'warning' | 'critical'; sources: string[] };
function changes(ctx: ModuleContext): Change[] {
  const { snapshot } = ctx;
  const { since } = snapshot.detail;
  if (!since) return [];
  const out: Change[] = [];
  for (const item of snapshot.conditions) {
    if (item.notedAt >= since) out.push({ at: item.notedAt, text: `New problem: ${item.display}`, tone: 'critical', sources: [item.id] });
  }
  for (const item of snapshot.detail.openWorklist) {
    if (item.kind === 'panic-result') out.push({ at: item.dueAt ?? snapshot.asOf, text: `Panic result: ${item.label}`, tone: 'critical', sources: [item.id] });
  }
  // Vitals out of range in the last day: the worst reading of each
  for (const series of snapshot.detail.vitalHistory) {
    const off = series.points.filter((point) => point.at >= since && outOfRange(series, point.value));
    if (off.length === 0) continue;
    const distance = (value: number) => Math.max(series.low - value, value - series.high);
    const worst = off.reduce((a, b) => (distance(b.value) > distance(a.value) ? b : a));
    out.push({ at: worst.at, text: `${series.display} ${worst.value} ${series.unit}${off.length > 1 ? ` (${off.length} readings out of range)` : ''}`, tone: 'warning', sources: [worst.id] });
  }
  const o2 = seriesOf(ctx, 'O2 flow rate');
  if (o2) {
    const before = [...o2.points].reverse().find((point) => point.at < since);
    const last = latestPoint(o2);
    if (before && last.at >= since && before.value !== last.value) out.push({ at: last.at, text: `Oxygen ${last.value ? `${last.value} L/min` : 'off, room air'} (was ${before.value ? `${before.value} L/min` : 'room air'})`, tone: last.value > before.value ? 'warning' : 'info', sources: [last.id] });
  }
  // Labs resulted in the last day: pertinent (out of range) ones only, with the value before
  for (const series of snapshot.detail.labHistory) {
    const index = series.points.findLastIndex((point) => point.at >= since);
    if (index < 0 || !outOfRange(series, series.points[index].value)) continue;
    const point = series.points[index];
    const previous = series.points[index - 1];
    out.push({ at: point.at, text: `${series.display} ${point.value} ${series.unit} (${point.value < series.low ? 'low' : 'high'}${previous ? `, was ${previous.value}` : ''})`, tone: 'warning', sources: [point.id] });
  }
  for (const item of snapshot.detail.reports) {
    if (item.performedAt < since) continue;
    out.push(item.status === 'final'
      ? { at: item.performedAt, text: `Resulted: ${item.display}: ${clip(item.impression, 90)}`, tone: item.abnormal ? 'warning' : 'info', sources: [item.id] }
      : { at: item.performedAt, text: `Pending: ${item.display}`, tone: 'info', sources: [item.id] });
  }
  for (const item of snapshot.detail.medications) {
    if (item.kind === 'home') continue;
    if (item.startedAt >= since && !/^once/i.test(item.frequency)) out.push({ at: item.startedAt, text: `Started ${item.display} ${item.dose} ${item.route} ${item.frequency}`, tone: 'info', sources: [item.id] });
    if (item.endedAt && item.endedAt >= since && item.status === 'discontinued') out.push({ at: item.endedAt, text: `Stopped ${item.display} ${item.dose}`, tone: 'info', sources: [item.id] });
  }
  for (const item of snapshot.detail.orders) {
    if (/discharge patient/i.test(item.display) && item.orderedAt >= since) {
      const disposition = dispositionOf(item.detail);
      out.push({ at: item.orderedAt, text: `Discharge order signed${disposition ? `: ${disposition}` : ''}`, tone: 'warning', sources: [item.id] });
    } else if (['Referrals', 'Equipment'].includes(item.category)) {
      if (item.orderedAt >= since) out.push({ at: item.orderedAt, text: `Ordered: ${item.display}`, tone: 'info', sources: [item.id] });
      else if (item.status === 'completed' && item.endedAt && item.endedAt >= since) out.push({ at: item.endedAt, text: `Done: ${item.display}`, tone: 'info', sources: [item.id] });
    }
  }
  const done = snapshot.detail.completedTasks.filter((item) => item.completedAt >= since);
  if (done.length) out.push({ at: done.map((item) => item.completedAt).sort().at(-1)!, text: `${count(done.length, 'discharge task')} done: ${clip(done.map((item) => item.label).join('; '), 120)}`, tone: 'info', sources: done.map((item) => item.id) });
  const rank = { critical: 0, warning: 1, info: 2 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone] || b.at.localeCompare(a.at));
}
const changeItem = (ctx: ModuleContext, change: Change): Of<'bullets'>['items'][number] => ({ text: change.text, detail: when(ctx, change.at), tone: change.tone, sources: change.sources });

// Things that could keep the patient in hospital, found by rules: the discharge-barriers module's
// fallback, and what the model weighs against the notes
type Barrier = { text: string; kind: 'medical' | 'logistics' | 'teaching' | 'family'; sources: string[] };
function barrierCandidates(ctx: ModuleContext): Barrier[] {
  const { snapshot } = ctx;
  const kindOf = (label: string): Barrier['kind'] => (/teach|demonstration|education|after[- ]visit|\bAVS\b/i.test(label) ? 'teaching' : /hgb|pain|vital|lab|ck\b|stable|plan of care/i.test(label) ? 'medical' : 'logistics');
  const iv = snapshot.activeMedications.filter((item) => item.kind === 'continuous' || (item.kind !== 'prn' && /\bIV\b/.test(item.route)));
  return [
    ...snapshot.latestVitals.filter((item) => item.abnormal).map((item) => ({ text: `${item.display} ${item.value} ${item.unit} out of range`, kind: 'medical' as const, sources: [item.id] })),
    ...snapshot.detail.reports.filter((item) => item.status !== 'final').map((item) => ({ text: `Result pending: ${item.display}`, kind: 'medical' as const, sources: [item.id] })),
    ...(iv.length ? [{ text: `Still on IV: ${iv.map((item) => item.display).join(', ')}`, kind: 'medical' as const, sources: iv.map((item) => item.id) }] : []),
    ...snapshot.tasks.filter((item) => !item.completed).map((item) => ({ text: `Not done: ${item.label}`, kind: kindOf(item.label), sources: [item.id] })),
    ...snapshot.detail.orders.filter((item) => ['Referrals', 'Equipment'].includes(item.category) && item.status === 'pended').map((item) => ({ text: `Not yet arranged: ${item.display}`, kind: 'logistics' as const, sources: [item.id] })),
  ];
}

// Clinical notes: a deterministic excerpt when the model's quote can't be trusted
const normalize = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();
// Whether an excerpt appears word for word in a note, ignoring spacing and case
export const isQuoted = (text: string, excerpt: string) => normalize(text).includes(normalize(excerpt));
// Splits only where punctuation is followed by a space, so "37.4" or "q6h." stay whole
const sentences = (text: string) => text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).filter(Boolean);
export function defaultExcerpt(text: string) {
  // Prefer the assessment or plan, which is what a nurse usually needs from a note
  const section = text.match(/\b(?:assessment(?:\s*(?:and|&)\s*plan)?|a\/p|plan)\s*[:\-]\s*([\s\S]+)/i);
  return sentences(section ? section[1] : text).slice(0, 2).join(' ');
}
// The first real sentence of a note's plan: skips all-caps headings and list numbers like "1."
const planLine = (text: string) => {
  const body = text.split('\n').filter((line) => line.trim() && line !== line.toUpperCase()).join(' ');
  return sentences(defaultExcerpt(body)).map((line) => line.replace(/^[A-Z][A-Z &/-]+:\s*/, '')).find((line) => line.split(' ').length >= 5) ?? sentences(body)[0] ?? '';
};
type SnapshotNote = PatientSnapshot['detail']['notes'][number];
const noteHeading = (note: SnapshotNote) => `${note.type} · ${note.author} · ${shortTime(note.createdAt)}`;
const noteItem = (note: SnapshotNote, excerpt: string, why?: string) => ({ noteId: note.id, heading: noteHeading(note), excerpt, why, fullText: note.text, sources: [note.id] });
// The newest note from each physician and case manager: where the plan and the discharge barriers
// are written (P_02: "Notes are the most updated source of information")
function planNotes({ snapshot }: ModuleContext) {
  const seen = new Set<string>();
  return snapshot.detail.notes.filter((note) => {
    if (!['physician', 'case-manager'].includes(note.role) || seen.has(note.author)) return false;
    seen.add(note.author);
    return true;
  }).slice(0, 4);
}

const ruleModules: RuleModule[] = [
  // ── At a glance: square tiles, two to a row ──
  {
    id: 'discharge-milestones',
    title: 'Discharge milestones',
    size: 'tile',
    description: 'How many of the five discharge milestones are done (order, med rec, education, transportation, AVS), and which are open.',
    topics: ['Discharge milestones'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }],
    attention: (ctx) => (dischargeOrder(ctx) && milestones(ctx).some((item) => !item.done) ? 'act' : null),
    build: (ctx) => {
      if (!hasDischargeWork(ctx)) return null;
      const all = milestones(ctx);
      const open = all.filter((item) => !item.done);
      const tone = open.length === 0 ? 'good' : dischargeOrder(ctx) ? 'warning' : 'neutral';
      return tile('Milestones', `${all.length - open.length} / ${all.length}`, tone, all.flatMap((item) => item.sources), open.length ? `Open: ${open.map((item) => item.label).join(', ')}` : 'All complete');
    },
  },
  {
    id: 'discharge-order',
    title: 'Discharge order',
    size: 'tile',
    description: 'Whether the discharge order is signed (the patient is medically cleared), when, and the disposition.',
    topics: ['Discharge order present'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }, { activity: 'Orders', subtab: 'Signed & Held' }],
    attention: (ctx) => (isNew(ctx, dischargeOrder(ctx)?.orderedAt) ? 'changed' : null),
    build: (ctx) => {
      const order = dischargeOrder(ctx);
      if (order) return tile('Discharge order', `Signed ${order.orderedAt.slice(11, 16)}`, 'good', [order.id], dispositionOf(order.detail) ? clip(dispositionOf(order.detail)!, 60) : dayOf(order.orderedAt), isNew(ctx, order.orderedAt));
      return hasDischargeWork(ctx) ? tile('Discharge order', 'Not yet', 'neutral', ctx.snapshot.encounter ? [ctx.snapshot.encounter.id] : [], 'Not medically cleared') : null;
    },
  },
  {
    id: 'target-discharge',
    title: 'Target discharge',
    size: 'tile',
    description: 'The estimated discharge date and what it depends on.',
    topics: ['Estimated discharge date'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }],
    attention: (ctx) => (targetPassed(ctx) && !dischargeOrder(ctx) ? 'act' : null),
    build: (ctx) => {
      const date = targetDate(ctx);
      const { expectedDischarge, id } = ctx.snapshot.patient;
      if (!date) return tile('Target discharge', 'Not set', 'neutral', [id], ctx.snapshot.encounter ? `GMLOS ${ctx.snapshot.patient.gmlos}` : undefined);
      const caption = expectedDischarge.replace(date[0], '').replace(/^[\s—–-]+|[()]/g, '').replace(/^target,?\s*/i, '').trim();
      return tile('Target discharge', `${date[1]}/${date[2]}`, targetPassed(ctx) && !dischargeOrder(ctx) ? 'warning' : 'neutral', [id], caption ? clip(capitalize(caption), 60) : undefined);
    },
  },
  {
    id: 'length-of-stay',
    title: 'Hospital day',
    size: 'tile',
    description: 'Day of the stay, admit date and the expected length of stay.',
    topics: ['Admission date'],
    pages: [{ activity: 'Navigators', subtab: 'Admission' }, { activity: 'Chart Review', subtab: 'Encounters' }],
    attention: ({ snapshot }) => (snapshot.encounter && snapshot.encounter.hoursSinceAdmission / 24 > parseFloat(snapshot.patient.gmlos) ? 'act' : null),
    build: ({ snapshot }) => {
      if (!snapshot.encounter) return null;
      const days = snapshot.encounter.hoursSinceAdmission / 24;
      const over = days > parseFloat(snapshot.patient.gmlos);
      return tile('Hospital day', `Day ${Math.floor(days) + 1}`, over ? 'warning' : 'neutral', [snapshot.encounter.id], `Admitted ${dayOf(snapshot.encounter.startedAt)} · GMLOS ${snapshot.patient.gmlos}`);
    },
  },
  {
    id: 'oxygen',
    title: 'Oxygen',
    size: 'tile',
    description: 'Oxygen requirement now (room air or liters) with the latest SpO2.',
    topics: ['Vital signs'],
    pages: [{ activity: 'Flowsheets', subtab: 'Vitals' }],
    attention: (ctx) => (vitalOf(ctx, 'SpO2')?.abnormal ? 'act' : vitalOf(ctx, 'O2 flow rate')?.value ? 'changed' : null),
    build: (ctx) => {
      const flow = vitalOf(ctx, 'O2 flow rate');
      const spo2 = vitalOf(ctx, 'SpO2');
      if (!flow && !spo2) return null;
      const series = seriesOf(ctx, 'O2 flow rate');
      // When the requirement last changed, e.g. "Room air since 10/28 11:30"
      const changedAt = series?.points.findLast((point, index) => index > 0 && point.value !== series.points[index - 1].value)?.at;
      const tone = spo2?.abnormal ? 'critical' : flow?.value ? 'warning' : 'good';
      const caption = [spo2 && `SpO2 ${spo2.value}%`, changedAt && `since ${shortTime(changedAt)}`].filter(Boolean).join(' · ');
      return tile('Oxygen', flow?.value ? `${flow.value} L/min` : 'Room air', tone, [flow?.id, spo2?.id].filter((id): id is string => Boolean(id)), caption, isNew(ctx, changedAt));
    },
  },
  {
    id: 'allergies-code',
    title: 'Code & isolation',
    size: 'tile',
    description: 'Code status, with isolation and allergies underneath.',
    topics: ['Code status', 'Isolation status', 'Allergies'],
    pages: [{ activity: 'Navigators', subtab: 'Admission' }],
    attention: ({ snapshot }) => (snapshot.patient.isolation && snapshot.patient.isolation !== 'None' ? 'act' : null),
    build: ({ snapshot }) => {
      const { codeStatus, isolation, allergies, id } = snapshot.patient;
      const isolated = Boolean(isolation && isolation !== 'None');
      // "Penicillin (childhood rash; …)" -> "Penicillin"
      const names = allergies.map((item) => item.replace(/\s*\(.*$/, '')).join(', ') || 'NKA';
      return tile('Code status', codeStatus, isolated ? 'warning' : 'neutral', [id], `${isolated ? `${isolation} · ` : ''}Allergies: ${names}`);
    },
  },
  {
    id: 'family-contact',
    title: 'Family contact',
    size: 'tile',
    description: 'Who to call and who is taking the patient home.',
    topics: ['Patient demographics', 'Caregiver & family support'],
    pages: [{ activity: 'Teams', subtab: 'Care Team' }],
    build: ({ snapshot }) => {
      const [first] = snapshot.detail.contacts;
      return first ? tile('Family contact', first.name, 'neutral', [snapshot.patient.id], `${first.relationship.replace(/\s*\(.*\)/, '')} · ${first.phone}`) : null;
    },
  },

  // ── Cards ──
  {
    id: 'what-changed',
    title: 'Since yesterday',
    size: 'wide',
    description: 'What changed in the last 24 hours: new problems, out-of-range vitals and labs, results back, medication and oxygen changes, discharge order and tasks done.',
    topics: ['Recent changes in condition', 'Imaging & test results', 'Lab results'],
    pages: [{ activity: 'Summary' }],
    attention: (ctx) => {
      const found = changes(ctx);
      return found.some((item) => item.tone === 'critical') ? 'act' : found.length ? 'changed' : null;
    },
    build: (ctx) => list('bullets', 'Since yesterday', changes(ctx).slice(0, 7).map((item) => changeItem(ctx, item))),
  },
  {
    id: 'discharge-barriers',
    title: 'Holding up discharge',
    size: 'wide',
    description: 'What is keeping the patient in hospital or could delay discharge (medical, logistics, teaching or family), from the checklist, pending results and the case management and physician notes.',
    topics: ['Discharge plan', 'DME delivered', 'Outpatient care established', 'Treatment progress'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }],
    attention: (ctx) => (barrierCandidates(ctx).length ? 'act' : null),
    build: (ctx) => list('bullets', 'Holding up discharge', barrierCandidates(ctx).slice(0, 5).map((item) => ({ text: item.text, detail: capitalize(item.kind), tone: 'warning' as const, sources: item.sources }))),
  },
  {
    id: 'notes-plan',
    title: 'Plan from the notes',
    size: 'wide',
    description: 'One line per physician and case manager on the plan in their newest note, with who wrote it and when.',
    topics: ['MD progress notes', 'Treatment progress', 'Care plan'],
    pages: [{ activity: 'Notes', subtab: 'Progress' }, { activity: 'Notes', subtab: 'All Notes' }, { activity: 'Summary' }],
    attention: (ctx) => (planNotes(ctx).some((note) => isNew(ctx, note.createdAt)) ? 'changed' : null),
    build: (ctx) => list('bullets', 'Plan from the notes', planNotes(ctx).map((note) => ({
      text: clip(planLine(note.text), 160), detail: `${note.type} · ${note.author} · ${when(ctx, note.createdAt)}`, tone: 'info' as const, changed: isNew(ctx, note.createdAt) || undefined, sources: [note.id],
    }))),
  },
  {
    id: 'safety-alerts',
    title: 'Safety alerts',
    size: 'wide',
    description: 'Out-of-range vitals and labs, overdue doses, panic results, running infusions, allergies and isolation, ranked by severity.',
    topics: ['Risk factors & safety alerts'],
    pages: [{ activity: 'Summary' }],
    attention: (ctx) => (safetyConcerns(ctx).some((item) => item.severity === 'high') ? 'act' : null),
    build: (ctx) => list('alerts', 'Safety alerts', safetyConcerns(ctx).slice(0, 6)),
  },
  {
    id: 'latest-vitals',
    title: 'Latest vitals',
    size: 'wide',
    description: 'Blood pressure, heart rate, respiratory rate, SpO2, temperature and pain, each with its 24-hour range; out-of-range ones flagged.',
    topics: ['Vital signs'],
    pages: [{ activity: 'Flowsheets', subtab: 'Vitals' }],
    attention: ({ snapshot }) => (snapshot.latestVitals.some((item) => item.abnormal) ? 'act' : null),
    build: (ctx) => {
      const items: Of<'metrics'>['items'] = [];
      // "24 h 68–76", so a single reading reads in context
      const range = (display: string) => {
        const points = seriesOf(ctx, display)?.points.filter((point) => isNew(ctx, point.at)) ?? [];
        if (points.length < 2) return undefined;
        const values = points.map((point) => point.value);
        return `24 h ${Math.min(...values)}–${Math.max(...values)}`;
      };
      const add = (label: string, display: string) => {
        const item = vitalOf(ctx, display);
        if (item) items.push({ label, value: `${item.value} ${item.unit}`, abnormal: item.abnormal, caption: range(display), sources: [item.id] });
      };
      const systolic = vitalOf(ctx, 'Systolic BP');
      const diastolic = vitalOf(ctx, 'Diastolic BP');
      if (systolic) items.push({ label: 'BP', value: diastolic ? `${systolic.value}/${diastolic.value}` : `${systolic.value}`, abnormal: systolic.abnormal || Boolean(diastolic?.abnormal), caption: range('Systolic BP')?.replace('24 h', '24 h SBP'), sources: [systolic.id, ...(diastolic ? [diastolic.id] : [])] });
      add('HR', 'Heart rate');
      add('RR', 'Respiratory rate');
      const spo2 = vitalOf(ctx, 'SpO2');
      const flow = vitalOf(ctx, 'O2 flow rate');
      if (spo2) items.push({ label: 'SpO2', value: `${spo2.value}%`, abnormal: spo2.abnormal, caption: flow?.value ? `on ${flow.value} L/min` : 'room air', sources: [spo2.id, ...(flow ? [flow.id] : [])] });
      add('Temp', 'Temperature');
      add('Pain', 'Pain score');
      const latest = ctx.snapshot.latestVitals.map((item) => item.at).sort().at(-1);
      return list('metrics', latest ? `Latest vitals · ${when(ctx, latest)}` : 'Latest vitals', items);
    },
  },
  {
    id: 'test-results',
    title: 'Imaging & tests',
    size: 'wide',
    description: 'Imaging, micro, pathology and other studies: pending ones first, then results with their impression, new ones flagged.',
    topics: ['Imaging & test results', 'Pending tests & results'],
    pages: [{ activity: 'Results' }, { activity: 'Chart Review', subtab: 'Imaging' }, { activity: 'Orders', subtab: 'Order Review' }],
    attention: (ctx) => (ctx.snapshot.detail.reports.some((item) => (item.status === 'final' && isNew(ctx, item.performedAt)) || item.status !== 'final') ? 'changed' : null),
    build: (ctx) => {
      const { reports } = ctx.snapshot.detail;
      const pending = reports.filter((item) => item.status !== 'final');
      const resulted = reports.filter((item) => item.status === 'final').slice(0, Math.max(2, 5 - pending.length));
      return list('fields', 'Imaging & tests', [
        ...pending.map((item) => ({ label: `${capitalize(item.category)} · ${item.status}`, value: item.display, sources: [item.id] })),
        ...resulted.map((item) => ({ label: `${capitalize(item.category)} · ${when(ctx, item.performedAt)}`, value: `${item.display}: ${clip(item.impression, 110)}`, changed: isNew(ctx, item.performedAt) || undefined, sources: [item.id] })),
      ]);
    },
  },
  {
    id: 'abnormal-labs',
    title: 'Pertinent labs',
    size: 'wide',
    description: 'Only the labs whose latest value is out of range, with the value before it; new ones flagged.',
    topics: ['Lab results'],
    pages: [{ activity: 'Results', subtab: 'All Results' }, { activity: 'Results', subtab: 'Labs' }, { activity: 'Chart Review', subtab: 'Labs' }],
    attention: (ctx) => (ctx.snapshot.detail.labHistory.some((series) => outOfRange(series, latestPoint(series).value) && isNew(ctx, latestPoint(series).at)) ? 'changed' : null),
    build: (ctx) => list('fields', 'Pertinent labs', ctx.snapshot.detail.labHistory.filter((series) => outOfRange(series, latestPoint(series).value)).map((series) => {
      const point = latestPoint(series);
      const previous = series.points.at(-2);
      return { label: `${series.display} · ${when(ctx, point.at)}`, value: `${point.value} ${series.unit} ${point.value < series.low ? 'low' : 'high'}${previous ? ` · was ${previous.value}` : ''}`, changed: isNew(ctx, point.at) || undefined, sources: [point.id] };
    })),
  },
  {
    id: 'med-changes',
    title: 'Medication changes',
    size: 'wide',
    description: 'Discharge prescriptions, medications started or stopped since the first day, and home medications held or changed; new ones flagged.',
    topics: ['Medication changes', 'Discharge medications'],
    pages: [{ activity: 'MAR' }, { activity: 'Orders', subtab: 'Home Meds' }, { activity: 'Chart Review', subtab: 'Meds' }],
    attention: (ctx) => (medChanges(ctx).some((item) => item.changed) ? 'changed' : null),
    build: (ctx) => list('fields', 'Medication changes', medChanges(ctx).slice(0, 8)),
  },
  {
    id: 'follow-ups',
    title: 'Services & follow-up',
    size: 'wide',
    description: 'Home services, equipment and follow-up appointments: done or booked, or still being arranged.',
    topics: ['Outpatient care established', 'DME delivered', 'Follow-up appointments', 'Home care needs'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }, { activity: 'Chart Review', subtab: 'Referrals' }, { activity: 'Teams', subtab: 'Care Team' }],
    attention: ({ snapshot }) => (snapshot.detail.followUps.some((item) => !item.done) ? 'act' : null),
    build: ({ snapshot }) => list('checklist', 'Services & follow-up', [...snapshot.detail.followUps].sort((a, b) => Number(a.done) - Number(b.done)).map((item) => ({ label: item.label, done: item.done, detail: clip(item.detail, 110), sources: [item.id] }))),
  },
  {
    id: 'before-leaving',
    title: 'Before they leave',
    size: 'wide',
    description: 'The bedside checks on the way out: vitals in range, lines removed, skin and wound checked, belongings gathered.',
    topics: ['Lines, drains & airways', 'Skin check', 'Patient belongings', 'Vital signs'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }, { activity: 'Flowsheets', subtab: 'LDA' }],
    attention: (ctx) => (dischargeOrder(ctx) && bedsideChecks(ctx).some((item) => !item.done) ? 'act' : null),
    build: (ctx) => (hasDischargeWork(ctx) ? list('checklist', 'Before they leave', bedsideChecks(ctx)) : null),
  },
  {
    id: 'discharge-checklist',
    title: 'Discharge checklist',
    size: 'wide',
    description: 'Every discharge task, open ones first.',
    topics: ['After visit summary', 'Self-care instructions'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }],
    build: (ctx) => {
      const done = new Map(ctx.snapshot.detail.completedTasks.map((item) => [item.id, item.completedAt]));
      return list('checklist', 'Discharge checklist', [...ctx.snapshot.tasks].sort((a, b) => Number(a.completed) - Number(b.completed)).map((item) => ({ label: item.label, done: item.completed, changed: isNew(ctx, done.get(item.id)) || undefined, sources: [item.id] })));
    },
  },
  {
    id: 'education',
    title: 'Teaching & teach-back',
    size: 'wide',
    description: 'Teaching documented for the patient and family, newest first; open items still need a return demonstration or teach-back.',
    topics: ['Self-care instructions', 'Warning signs & when to seek help', 'Caregiver & family support'],
    pages: [{ activity: 'Flowsheets', subtab: 'Education' }, { activity: 'Navigators', subtab: 'Discharge' }],
    attention: ({ snapshot }) => (snapshot.detail.education.slice(0, 3).some((item) => item.open) ? 'act' : null),
    build: (ctx) => list('timeline', 'Teaching & teach-back', ctx.snapshot.detail.education.slice(0, 6).map((item) => ({ at: item.at, text: item.finding, status: item.open ? 'due' as const : 'done' as const, changed: isNew(ctx, item.at) || undefined, sources: [item.id] }))),
  },
  {
    id: 'problems',
    title: "Why they're here",
    size: 'wide',
    description: 'Reason for admission, the principal problem and the other active problems, new ones flagged.',
    topics: ['Reason for admission', 'Primary diagnosis', 'Medical history'],
    pages: [{ activity: 'Navigators', subtab: 'Admission' }, { activity: 'Chart Review', subtab: 'Encounters' }, { activity: 'History' }],
    attention: (ctx) => (ctx.snapshot.conditions.some((item) => isNew(ctx, item.notedAt)) ? 'changed' : null),
    build: (ctx) => {
      const { encounter, conditions } = ctx.snapshot;
      const ordered = [...conditions].sort((a, b) => Number(b.principal) - Number(a.principal) || Number(isNew(ctx, b.notedAt)) - Number(isNew(ctx, a.notedAt)));
      return list('fields', "Why they're here", [
        ...(encounter ? [{ label: `Admitted ${dayOf(encounter.startedAt)}`, value: encounter.reason, sources: [encounter.id] }] : []),
        ...ordered.slice(0, 6).map((item) => ({ label: item.principal ? 'Principal problem' : isNew(ctx, item.notedAt) ? `New ${dayOf(item.notedAt)}` : 'Active', value: item.display, changed: isNew(ctx, item.notedAt) || undefined, sources: [item.id] })),
      ]);
    },
  },
  {
    id: 'care-team',
    title: 'Care team',
    size: 'wide',
    description: 'Who is following the patient now: physicians, case manager, therapists and nurses.',
    topics: ['Team following patient'],
    pages: [{ activity: 'Teams', subtab: 'Treatment Team' }],
    build: ({ snapshot }) => {
      const order = ['physician', 'case-manager', 'nurse', 'therapist', 'pharmacist'];
      const team = [...snapshot.detail.careTeam].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role));
      return list('fields', 'Care team', team.map((item) => ({ label: capitalize(item.role.replace('-', ' ')), value: item.name, sources: [item.id] })));
    },
  },
  {
    id: 'vital-trends',
    title: 'Vital trends',
    size: 'wide',
    description: 'Vital signs over the stay as small charts against their normal range.',
    topics: ['Vital signs', 'Treatment progress'],
    pages: [{ activity: 'Flowsheets', subtab: 'Vitals' }, { activity: 'Results', subtab: 'Graph' }],
    build: ({ snapshot }) => {
      const series = trendSeries(snapshot.detail.vitalHistory.filter((item) => trendVitals.includes(item.display)));
      return series.length ? { type: 'trend', module: '', about: '', title: 'Vital trends', series } : null;
    },
  },
  {
    id: 'lab-trends',
    title: 'Lab trends',
    size: 'wide',
    description: 'Labs drawn more than once as small charts, abnormal ones first.',
    topics: ['Lab results', 'Treatment progress'],
    pages: [{ activity: 'Results', subtab: 'Labs' }, { activity: 'Results', subtab: 'Graph' }],
    build: ({ snapshot }) => {
      const repeated = snapshot.detail.labHistory.filter((series) => series.points.length >= 2);
      const ordered = [...repeated].sort((a, b) => Number(outOfRange(b, latestPoint(b).value)) - Number(outOfRange(a, latestPoint(a).value)));
      const series = trendSeries(ordered).slice(0, 4);
      return series.length ? { type: 'trend', module: '', about: '', title: 'Lab trends', series } : null;
    },
  },
  {
    id: 'note-highlights',
    title: 'Note highlights',
    size: 'wide',
    description: 'Quoted passages from clinical notes that matter for the open page, each linking to the full note.',
    topics: ['MD progress notes'],
    pages: [{ activity: 'Notes' }, { activity: 'Chart Review', subtab: 'Notes' }],
    build: ({ snapshot }) => list('noteExcerpt', 'Note highlights', snapshot.detail.notes.slice(0, 3).map((note) => noteItem(note, defaultExcerpt(note.text)))),
  },
  {
    id: 'meds-due',
    title: 'Medications due',
    size: 'wide',
    description: 'Doses still to give, in time order, overdue ones flagged.',
    topics: ['Current medications'],
    pages: [{ activity: 'MAR', subtab: 'Scheduled' }],
    attention: ({ snapshot }) => (snapshot.detail.administrations.some((item) => item.overdue) ? 'act' : null),
    build: ({ snapshot }) => list('timeline', 'Medications due', snapshot.detail.administrations.filter((item) => item.status === 'due').map((item) => ({ at: item.scheduledAt, text: `${item.medication} ${item.dose}`, status: item.overdue ? 'overdue' as const : 'due' as const, sources: [item.id] }))),
  },
  {
    id: 'running-infusions',
    title: 'Running infusions',
    size: 'wide',
    description: 'Continuous infusions and their last documented rate.',
    topics: ['Current medications', 'Treatments & procedures'],
    pages: [{ activity: 'MAR', subtab: 'Continuous' }, { activity: 'Flowsheets', subtab: 'Intake/Output' }, { activity: 'Intake/Output' }],
    build: (ctx) => list('fields', 'Running infusions', ctx.snapshot.activeMedications.filter((item) => item.kind === 'continuous').map((item) => {
      const last = lastAdministration(ctx, item.id);
      return { label: item.display, value: last ? `${last.dose} · ${last.status} ${shortTime(last.administeredAt ?? last.scheduledAt)}` : item.dose, sources: [item.id, ...(last ? [last.id] : [])] };
    })),
  },
  {
    id: 'prn-medications',
    title: 'PRN medications',
    size: 'wide',
    description: 'As-needed medications and when each was last given.',
    topics: ['Current medications', 'Current symptoms'],
    pages: [{ activity: 'MAR', subtab: 'PRN' }],
    build: (ctx) => list('fields', 'PRN medications', ctx.snapshot.detail.prnMedications.map((item) => {
      const last = lastAdministration(ctx, item.id);
      const given = last?.administeredAt ? `last given ${shortTime(last.administeredAt)}` : 'not given yet';
      return { label: item.display, value: `${item.dose} ${item.frequency} · ${given}`, sources: [item.id, ...(last ? [last.id] : [])] };
    })),
  },
  {
    id: 'recent-administrations',
    title: 'Recently given',
    size: 'wide',
    description: 'The latest doses given, held or changed.',
    topics: ['Current medications'],
    pages: [{ activity: 'MAR', subtab: 'Completed' }, { activity: 'Summary', subtab: 'Given Medications' }],
    build: ({ snapshot }) => {
      const recent = snapshot.detail.administrations.filter((item) => item.administeredAt).sort((a, b) => b.administeredAt!.localeCompare(a.administeredAt!)).slice(0, 6);
      return list('timeline', 'Recently given', recent.map((item) => ({ at: item.administeredAt!, text: `${item.medication} ${item.dose} · ${item.status}`, status: item.status === 'given' ? 'done' as const : 'info' as const, sources: [item.id] })));
    },
  },
  {
    id: 'open-orders',
    title: 'Open orders',
    size: 'wide',
    description: 'Active and pended orders, urgent ones first.',
    topics: ['Active orders'],
    pages: [{ activity: 'Orders', subtab: 'Active' }, { activity: 'Orders', subtab: 'Order Review' }, { activity: 'Orders', subtab: 'Cosign/Second Sign' }],
    build: ({ snapshot }) => {
      const rank = { STAT: 0, Urgent: 1, Timed: 2, Routine: 3 } as Record<string, number>;
      const open = snapshot.openOrders.filter((item) => item.status !== 'signed-held').sort((a, b) => rank[a.priority] - rank[b.priority]).slice(0, 8);
      return list('fields', 'Open orders', open.map((item) => ({ label: `${item.category}${item.priority === 'Routine' ? '' : ` · ${item.priority}`}`, value: `${item.display}${item.status === 'pended' ? ' (pended)' : ''}`, sources: [item.id] })));
    },
  },
  {
    id: 'held-orders',
    title: 'Held for discharge',
    size: 'wide',
    description: 'Orders signed and held until the patient leaves.',
    topics: ['Discharge medications'],
    pages: [{ activity: 'Orders', subtab: 'Signed & Held' }],
    build: ({ snapshot }) => list('fields', 'Held for discharge', snapshot.openOrders.filter((item) => item.status === 'signed-held').map((item) => ({ label: item.category, value: item.display, sources: [item.id] }))),
  },
  {
    id: 'intake-output',
    title: 'Intake & output',
    size: 'wide',
    description: 'Intake, output and net balance over the last 24 hours.',
    topics: [],
    pages: [{ activity: 'Flowsheets', subtab: 'Intake/Output' }, { activity: 'Intake/Output' }, { activity: 'Summary', subtab: 'Intake/Output' }],
    build: ({ snapshot }) => {
      const { intakeMl, outputMl, intakeIds, outputIds } = snapshot.detail.intakeOutput;
      if (!intakeMl && !outputMl) return null;
      const net = intakeMl - outputMl;
      return list('metrics', 'Intake & output · 24 h', [
        { label: 'Intake', value: `${intakeMl} mL`, abnormal: false, sources: intakeIds },
        { label: 'Output', value: `${outputMl} mL`, abnormal: false, sources: outputIds },
        { label: 'Net', value: `${net >= 0 ? '+' : ''}${net} mL`, abnormal: false, sources: [...intakeIds, ...outputIds] },
      ]);
    },
  },
  {
    id: 'assessments',
    title: 'Assessments',
    size: 'wide',
    description: 'The latest finding for each assessment group, abnormal ones first.',
    topics: ['Current symptoms'],
    pages: [{ activity: 'Flowsheets', subtab: 'Shift Assessment' }],
    build: (ctx) => list('fields', 'Assessments', [...ctx.snapshot.detail.latestAssessments].sort((a, b) => Number(b.abnormal) - Number(a.abnormal)).slice(0, 8).map((item) => ({ label: `${item.abnormal ? '⚠ ' : ''}${item.group}`, value: item.finding, changed: isNew(ctx, item.at) && item.abnormal ? true : undefined, sources: [item.id] }))),
  },
  {
    id: 'lines-drains',
    title: 'Lines & drains',
    size: 'wide',
    description: 'Lines, drains and airways still in place, with their last check.',
    topics: ['Lines, drains & airways'],
    pages: [{ activity: 'Flowsheets', subtab: 'LDA' }, { activity: 'Chart Review', subtab: 'LDAs' }],
    build: ({ snapshot }) => list('fields', 'Lines & drains', snapshot.detail.lines.map((item) => ({ label: item.type, value: `${item.site} · ${item.detail}${item.lastFinding ? ` · ${item.lastFinding}` : ''}`, sources: [item.id] }))),
  },
  {
    id: 'worklist',
    title: 'Open worklist',
    size: 'wide',
    description: 'Nursing work still open: unacknowledged orders, panic results, reassessments and documentation, overdue first.',
    topics: ['Active orders'],
    pages: [{ activity: 'Summary', subtab: 'Index' }],
    attention: ({ snapshot }) => (snapshot.detail.openWorklist.some((item) => item.overdue || item.kind === 'panic-result') ? 'act' : null),
    build: ({ snapshot }) => list('checklist', 'Open worklist', [...snapshot.detail.openWorklist].sort((a, b) => Number(b.overdue) - Number(a.overdue)).map((item) => ({ label: item.label, done: false, detail: item.dueAt ? `${item.overdue ? 'Overdue since' : 'Due'} ${shortTime(item.dueAt)}` : undefined, sources: [item.id] }))),
  },
  {
    id: 'home-medications',
    title: 'Home medications',
    size: 'wide',
    description: 'What the patient takes at home.',
    topics: ['Current medications'],
    pages: [{ activity: 'Chart Review', subtab: 'Meds' }, { activity: 'Orders', subtab: 'Home Meds' }],
    build: ({ snapshot }) => list('fields', 'Home medications', snapshot.detail.homeMedications.map((item) => ({ label: item.display, value: `${item.dose} ${item.frequency}${item.status === 'active' ? '' : ` · ${item.status}`}`, sources: [item.id] }))),
  },
];

// Discharge prescriptions, inpatient starts and stops after the first day, and home medications
// that were held or changed. P_02: "Would be helpful for new meds to be highlighted"
function medChanges(ctx: ModuleContext): Of<'fields'>['items'] {
  const { snapshot } = ctx;
  const firstDay = snapshot.encounter ? new Date(Date.parse(`${snapshot.encounter.startedAt}Z`) + 24 * 36e5).toISOString().slice(0, 19) : '';
  const rx = snapshot.detail.orders.filter((item) => item.category === 'Medications' && /discharge prescription/i.test(item.display) && item.status !== 'discontinued');
  const started = snapshot.detail.medications.filter((item) => item.kind !== 'home' && item.status === 'active' && item.startedAt > firstDay);
  const stopped = snapshot.detail.medications.filter((item) => item.kind !== 'home' && item.status === 'discontinued' && item.endedAt && item.endedAt > firstDay);
  const home = snapshot.detail.homeMedications.filter((item) => item.status !== 'active' || !/^(continued)?$/i.test(snapshot.detail.medications.find((med) => med.id === item.id)?.comment ?? ''));
  const comment = (id: string) => snapshot.detail.medications.find((med) => med.id === id)?.comment ?? '';
  return [
    ...rx.map((item) => ({ label: `Discharge Rx${item.status === 'pended' ? ' · pended' : ''}`, value: `${item.display.replace(/\s*\(discharge prescription\)/i, '')}: ${clip(item.detail, 80)}`, changed: isNew(ctx, item.orderedAt) || undefined, sources: [item.id] })),
    ...started.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).map((item) => ({ label: `Started ${dayOf(item.startedAt)}`, value: `${item.display} ${item.dose} ${item.route} ${item.frequency}`, changed: isNew(ctx, item.startedAt) || undefined, sources: [item.id] })),
    ...stopped.sort((a, b) => b.endedAt!.localeCompare(a.endedAt!)).map((item) => ({ label: `Stopped ${dayOf(item.endedAt!)}`, value: `${item.display} ${item.dose}`, changed: isNew(ctx, item.endedAt) || undefined, sources: [item.id] })),
    ...home.map((item) => ({ label: `Home med · ${item.status}`, value: `${item.display} ${item.dose}${comment(item.id) ? `: ${clip(comment(item.id), 70)}` : ''}`, sources: [item.id] })),
  ];
}

// P_02's checks on the way out the door, from the chart
function bedsideChecks(ctx: ModuleContext): Of<'checklist'>['items'] {
  const { snapshot } = ctx;
  const abnormal = snapshot.latestVitals.filter((item) => item.abnormal);
  const latest = snapshot.latestVitals.map((item) => item.at).sort().at(-1);
  const skin = snapshot.detail.latestAssessments.filter((item) => /skin|wound|incision/i.test(item.group)).sort((a, b) => b.at.localeCompare(a.at));
  const belongings = snapshot.tasks.filter((item) => /belongings/i.test(item.label));
  return [
    { label: 'Vitals in range', done: abnormal.length === 0, detail: abnormal.length ? abnormal.map((item) => `${item.display} ${item.value} ${item.unit}`).join(', ') : latest ? `Last set ${when(ctx, latest)}` : undefined, sources: (abnormal.length ? abnormal : snapshot.latestVitals.slice(0, 1)).map((item) => item.id) },
    { label: snapshot.detail.lines.length ? 'Lines and drains: remove or keep?' : 'Lines and drains out', done: snapshot.detail.lines.length === 0, detail: snapshot.detail.lines.map((item) => `${item.type} (${item.site})`).join(', ') || undefined, sources: snapshot.detail.lines.map((item) => item.id) },
    ...(skin.length ? [{ label: 'Skin and wound check', done: !skin[0].abnormal && isNew(ctx, skin[0].at), detail: `${skin[0].group}: ${clip(skin[0].finding, 80)} · ${when(ctx, skin[0].at)}`, sources: [skin[0].id] }] : []),
    ...(belongings.length ? [{ label: 'Belongings gathered', done: belongings.every((item) => item.completed), sources: belongings.map((item) => item.id) }] : []),
  ];
}

// Summary and the discharge navigator pull from the whole chart; other tabs lead with their own modules
function aboutPage(module: RuleModule, context: NurseContext) {
  return module.pages !== 'all' && module.pages.some((page) => page.activity === context.activity && (!page.subtab || page.subtab === context.subtab));
}

// A view from the rules alone: the nurse's kept modules this fallback can build, then the
// highest-rated modules for this workflow and stage that have something to show, up to seven, tiles first
export function fallbackView(ctx: ModuleContext, hidden: string[], kept: ModuleIntent[]): UiComponent[] {
  const workflow = workflowOf(ctx.context);
  const onSummary = ctx.context.activity === 'Summary';
  const bonus = { act: 1.5, changed: 0.5 };
  const built = ruleModules.filter((module) => !hidden.includes(module.id)).flatMap((module) => {
    const component = renderModule(module, ctx);
    if (!component) return [];
    const attention = module.attention?.(ctx);
    const pageFirst = workflow === 'overview' && !onSummary && aboutPage(module, ctx.context) ? 3 : 0;
    return [{ module, component, score: topicScore(module.topics, workflow, ctx.stage.stage, onSummary) + (attention ? bonus[attention] : 0) + pageFirst }];
  });
  const keptIds = kept.map((item) => item.id);
  const own = built.filter((item) => keptIds.includes(item.module.id));
  const picks = built.filter((item) => !keptIds.includes(item.module.id)).sort((a, b) => b.score - a.score).slice(0, Math.max(2, 7 - kept.length));
  // Tiles sit two to a row, so an odd one out goes (the lowest-rated, as picks are sorted)
  const tiles = picks.filter((item) => item.module.size === 'tile');
  const ordered = [...tiles.slice(0, tiles.length - (tiles.length % 2)), ...picks.filter((item) => item.module.size === 'wide')];
  return [...own, ...ordered].map((item) => item.component);
}

function renderModule(module: RuleModule, ctx: ModuleContext): UiComponent | null {
  const component = module.build(ctx);
  return component && { ...component, module: module.id, about: module.description };
}
