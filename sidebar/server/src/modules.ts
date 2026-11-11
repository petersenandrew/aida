import type { NurseContext } from '@app/contracts';
import type { ModuleIntent, StageAssessment } from '@app/contracts/sidebar';
import type { Category, UiComponent } from '@app/sidebar-catalog';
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
  // Sets the card's color
  category: Category;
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
// A card, or null when it has nothing to show. Module id, about and category are filled in by renderModule.
function card<K extends UiComponent['type']>(type: K, title: string, items: Of<K>['items'], extra?: Partial<Of<K>>): UiComponent | null {
  return items.length ? ({ type, module: '', about: '', category: 'clinical', title, items, ...extra } as unknown as UiComponent) : null;
}

type Series = PatientSnapshot['detail']['labHistory'][number];
const severityRank = { high: 0, medium: 1, low: 2 } as const;
const vitalOf = ({ snapshot }: ModuleContext, display: string) => snapshot.latestVitals.find((item) => item.display === display);
const seriesOf = ({ snapshot }: ModuleContext, display: string) => snapshot.detail.vitalHistory.find((item) => item.display === display);
const latestPoint = (series: Series) => series.points[series.points.length - 1];
const outOfRange = (series: Series, value: number) => value < series.low || value > series.high;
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
  const completedAt = new Map(snapshot.detail.completedTasks.map((item) => [item.id, item.completedAt]));
  const fromTasks = (label: string, found: PatientSnapshot['tasks']) => {
    const done = found.length > 0 && found.every((item) => item.completed);
    return { label, done, at: done ? found.map((item) => completedAt.get(item.id) ?? '').sort().at(-1) || undefined : undefined, sources: found.map((item) => item.id) };
  };
  return [
    { label: 'Discharge order', done: Boolean(order), at: order?.orderedAt, sources: order ? [order.id] : snapshot.encounter ? [snapshot.encounter.id] : [] },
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

// Clinical notes: the lines a nurse usually needs from a note
// Splits only where punctuation is followed by a space, so "37.4" or "q6h." stay whole
const sentences = (text: string) => text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).filter(Boolean);
function defaultExcerpt(text: string) {
  // Prefer the assessment or plan, which is what a nurse usually needs from a note
  const section = text.match(/\b(?:assessment(?:\s*(?:and|&)\s*plan)?|a\/p|plan)\s*[:\-]\s*([\s\S]+)/i);
  return sentences(section ? section[1] : text).slice(0, 2).join(' ');
}
// The first real sentence of a note's plan: skips all-caps headings and list numbers like "1."
const planLine = (text: string) => {
  const body = text.split('\n').filter((line) => line.trim() && line !== line.toUpperCase()).join(' ');
  return sentences(defaultExcerpt(body)).map((line) => line.replace(/^[A-Z][A-Z &/-]+:\s*/, '')).find((line) => line.split(' ').length >= 5) ?? sentences(body)[0] ?? '';
};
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
  // ── Discharge ──
  {
    id: 'discharge-progress',
    title: 'Discharge progress',
    category: 'discharge',
    description: 'Where the five discharge milestones stand (order, med rec, education, transportation, AVS).',
    topics: ['Discharge milestones'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }],
    attention: (ctx) => (dischargeOrder(ctx) && milestones(ctx).some((item) => !item.done) ? 'act' : null),
    build: (ctx) => {
      if (!hasDischargeWork(ctx)) return null;
      const all = milestones(ctx);
      const next = all.findIndex((item) => !item.done);
      const done = all.filter((item) => item.done).length;
      return card('tracker', 'Discharge progress', all.map((item, index) => ({
        label: item.label,
        state: item.done ? 'done' as const : index === next ? 'current' as const : 'pending' as const,
        status: item.done ? 'Completed' : index === next ? 'Up next' : 'Not started',
        at: item.at,
        sources: item.sources,
      })), { status: { label: `${done} of ${all.length} done`, tone: done === all.length ? 'good' : 'neutral' } });
    },
  },
  {
    id: 'discharge-plan',
    title: 'Discharge plan',
    category: 'discharge',
    description: 'The estimated discharge date, destination, whether the discharge order is signed, and equipment.',
    topics: ['Estimated discharge date', 'Discharge order present', 'DME delivered'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }, { activity: 'Orders', subtab: 'Signed & Held' }],
    attention: (ctx) => (targetPassed(ctx) && !dischargeOrder(ctx) ? 'act' : isNew(ctx, dischargeOrder(ctx)?.orderedAt) ? 'changed' : null),
    build: (ctx) => {
      if (!hasDischargeWork(ctx) && !targetDate(ctx)) return null;
      const { snapshot } = ctx;
      const date = targetDate(ctx);
      const order = dischargeOrder(ctx);
      const encounter = snapshot.encounter ? [snapshot.encounter.id] : [];
      const caption = date && snapshot.patient.expectedDischarge.replace(date[0], '').replace(/^[\s—–-]+|[()]/g, '').replace(/^target,?\s*/i, '').trim();
      const equipment = snapshot.detail.orders.filter((item) => item.category === 'Equipment' && item.status !== 'discontinued');
      return card('infoRow', 'Discharge plan', [
        { label: 'Estimated discharge', value: date ? `${date[1]}/${date[2]}/${date[3]}` : 'Not set', detail: caption ? clip(capitalize(caption), 60) : undefined, status: targetPassed(ctx) && !order ? { label: 'Date passed', tone: 'warning' as const } : undefined, sources: [snapshot.patient.id] },
        { label: 'Destination', value: (order && dispositionOf(order.detail)) || 'Not available', sources: order ? [order.id] : encounter },
        { label: 'Discharge order', value: order ? `Signed ${when(ctx, order.orderedAt)}` : 'Not placed', status: order ? undefined : { label: 'Not medically cleared', tone: 'neutral' as const }, sources: order ? [order.id] : encounter },
        ...equipment.map((item) => ({ label: 'Equipment', value: item.display, status: item.status === 'completed' || /\bdelivered\b/i.test(item.detail) ? { label: 'Delivered', tone: 'good' as const } : item.status === 'pended' ? { label: 'Not ordered yet', tone: 'warning' as const } : { label: 'Ordered', tone: 'neutral' as const }, sources: [item.id] })),
      ]);
    },
  },
  {
    id: 'discharge-barriers',
    title: 'Holding up discharge',
    category: 'discharge',
    description: 'What is keeping the patient in hospital or could delay discharge (medical, logistics, teaching or family), from the checklist, pending results and the case management and physician notes.',
    topics: ['Discharge plan', 'DME delivered', 'Outpatient care established', 'Treatment progress'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }],
    attention: (ctx) => (barrierCandidates(ctx).length ? 'act' : null),
    build: (ctx) => card('list', 'Holding up discharge', barrierCandidates(ctx).slice(0, 5).map((item) => ({ text: item.text, details: [capitalize(item.kind)], tone: 'warning' as const, sources: item.sources }))),
  },
  {
    id: 'discharge-checklist',
    title: 'Discharge checklist',
    category: 'discharge',
    description: 'Every discharge task, open ones first.',
    topics: ['After visit summary', 'Self-care instructions'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }],
    build: (ctx) => {
      const done = new Map(ctx.snapshot.detail.completedTasks.map((item) => [item.id, item.completedAt]));
      return card('checklist', 'Discharge checklist', [...ctx.snapshot.tasks].sort((a, b) => Number(a.completed) - Number(b.completed)).map((item) => {
        const at = done.get(item.id);
        return { label: item.label, done: item.completed, detail: at ? `Completed ${when(ctx, at)}` : undefined, sources: [item.id] };
      }));
    },
  },
  {
    id: 'follow-ups',
    title: 'Services & follow-up',
    category: 'discharge',
    description: 'Home services, equipment and follow-up appointments: done or booked, or still being arranged.',
    topics: ['Outpatient care established', 'DME delivered', 'Follow-up appointments', 'Home care needs'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }, { activity: 'Chart Review', subtab: 'Referrals' }, { activity: 'Teams', subtab: 'Care Team' }],
    attention: ({ snapshot }) => (snapshot.detail.followUps.some((item) => !item.done) ? 'act' : null),
    build: ({ snapshot }) => card('checklist', 'Services & follow-up', [...snapshot.detail.followUps].sort((a, b) => Number(a.done) - Number(b.done)).map((item) => ({ label: item.label, done: item.done, detail: clip(item.detail, 110), sources: [item.id] }))),
  },
  {
    id: 'appointments',
    title: 'Appointments',
    category: 'discharge',
    description: 'Follow-up visits booked after discharge, by date.',
    topics: ['Follow-up appointments', 'Outpatient care established'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }, { activity: 'Chart Review', subtab: 'Encounters' }],
    build: ({ snapshot }) => card('calendar', 'Appointments', snapshot.detail.appointments.map((item) => ({ date: item.at.slice(0, 10), time: item.at.slice(11, 16), title: item.department, detail: clip(`${item.provider} · ${item.reason}`, 70), sources: [item.id] }))),
  },
  {
    id: 'before-leaving',
    title: 'Before they leave',
    category: 'discharge',
    description: 'The bedside checks on the way out: vitals in range, lines removed, skin and wound checked, belongings gathered.',
    topics: ['Lines, drains & airways', 'Skin check', 'Patient belongings', 'Vital signs'],
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }, { activity: 'Flowsheets', subtab: 'LDA' }],
    attention: (ctx) => (dischargeOrder(ctx) && bedsideChecks(ctx).some((item) => !item.done) ? 'act' : null),
    build: (ctx) => (hasDischargeWork(ctx) ? card('checklist', 'Before they leave', bedsideChecks(ctx)) : null),
  },

  // ── Updates ──
  {
    id: 'what-changed',
    title: 'Since yesterday',
    category: 'updates',
    description: 'What changed in the last 24 hours: new problems, out-of-range vitals and labs, results back, medication and oxygen changes, discharge order and tasks done.',
    topics: ['Recent changes in condition', 'Imaging & test results', 'Lab results'],
    pages: [{ activity: 'Summary' }],
    attention: (ctx) => {
      const found = changes(ctx);
      return found.some((item) => item.tone === 'critical') ? 'act' : found.length ? 'changed' : null;
    },
    build: (ctx) => card('textBlock', 'Since yesterday', changes(ctx).slice(0, 4).map((item) => ({ text: `${item.text} · ${when(ctx, item.at)}`, sources: item.sources }))),
  },

  // ── Background ──
  {
    id: 'admission-facts',
    title: 'Stay & code status',
    category: 'background',
    description: 'Hospital day against the expected stay, code status, isolation and allergies.',
    topics: ['Admission date', 'Code status', 'Isolation status', 'Allergies'],
    pages: [{ activity: 'Navigators', subtab: 'Admission' }, { activity: 'Chart Review', subtab: 'Encounters' }],
    attention: ({ snapshot }) => (snapshot.patient.isolation && snapshot.patient.isolation !== 'None' ? 'act' : null),
    build: ({ snapshot }) => {
      const { codeStatus, isolation, allergies, id, gmlos } = snapshot.patient;
      const days = snapshot.encounter ? snapshot.encounter.hoursSinceAdmission / 24 : 0;
      const over = days > parseFloat(gmlos);
      return card('infoRow', 'Stay & code status', [
        ...(snapshot.encounter ? [{ label: 'Hospital day', value: `Day ${Math.floor(days) + 1}`, detail: `Admitted ${dayOf(snapshot.encounter.startedAt)} · GMLOS ${gmlos}`, status: over ? { label: 'Past GMLOS', tone: 'warning' as const } : undefined, sources: [snapshot.encounter.id] }] : []),
        { label: 'Code status', value: codeStatus, sources: [id] },
        ...(isolation && isolation !== 'None' ? [{ label: 'Isolation', value: isolation, status: { label: 'Precautions', tone: 'warning' as const }, sources: [id] }] : []),
        // "Penicillin (childhood rash; …)" -> "Penicillin"
        { label: 'Allergies', value: allergies.map((item) => item.replace(/\s*\(.*$/, '')).join(', ') || 'NKA', sources: [id] },
      ]);
    },
  },
  {
    id: 'family-contact',
    title: 'Family contact',
    category: 'background',
    description: 'Who to call and who is taking the patient home.',
    topics: ['Patient demographics', 'Caregiver & family support'],
    pages: [{ activity: 'Teams', subtab: 'Care Team' }],
    build: ({ snapshot }) => card('infoRow', 'Family contact', snapshot.detail.contacts.map((item) => ({ label: item.relationship.replace(/\s*\(.*\)/, ''), value: item.name, detail: item.phone, sources: [snapshot.patient.id] }))),
  },
  {
    id: 'problems',
    title: "Why they're here",
    category: 'background',
    description: 'Reason for admission, the principal problem and the other active problems, new ones flagged.',
    topics: ['Reason for admission', 'Primary diagnosis', 'Medical history'],
    pages: [{ activity: 'Navigators', subtab: 'Admission' }, { activity: 'Chart Review', subtab: 'Encounters' }, { activity: 'History' }],
    attention: (ctx) => (ctx.snapshot.conditions.some((item) => isNew(ctx, item.notedAt)) ? 'changed' : null),
    build: (ctx) => {
      const { encounter, conditions } = ctx.snapshot;
      const ordered = [...conditions].sort((a, b) => Number(b.principal) - Number(a.principal) || Number(isNew(ctx, b.notedAt)) - Number(isNew(ctx, a.notedAt)));
      return card('infoRow', "Why they're here", [
        ...(encounter ? [{ label: `Admitted ${dayOf(encounter.startedAt)}`, value: encounter.reason, sources: [encounter.id] }] : []),
        ...ordered.slice(0, 5).map((item) => ({ label: item.principal ? 'Principal problem' : 'Active problem', value: item.display, status: isNew(ctx, item.notedAt) ? { label: `New ${dayOf(item.notedAt)}`, tone: 'warning' as const } : undefined, sources: [item.id] })),
      ]);
    },
  },
  {
    id: 'home-medications',
    title: 'Home medications',
    category: 'background',
    description: 'What the patient takes at home.',
    topics: ['Current medications'],
    pages: [{ activity: 'Chart Review', subtab: 'Meds' }, { activity: 'Orders', subtab: 'Home Meds' }],
    build: ({ snapshot }) => card('list', 'Home medications', snapshot.detail.homeMedications.map((item) => ({ text: item.display, details: [`${item.dose} · ${item.frequency}`, ...(item.status === 'active' ? [] : [capitalize(item.status)])], sources: [item.id] }))),
  },

  // ── Clinical status & safety ──
  {
    id: 'safety-alerts',
    title: 'Safety alerts',
    category: 'clinical',
    description: 'Out-of-range vitals and labs, overdue doses, panic results, running infusions, allergies and isolation, ranked by severity.',
    topics: ['Risk factors & safety alerts'],
    pages: [{ activity: 'Summary' }],
    attention: (ctx) => (safetyConcerns(ctx).some((item) => item.severity === 'high') ? 'act' : null),
    build: (ctx) => {
      const concerns = safetyConcerns(ctx).slice(0, 5);
      const high = concerns.filter((item) => item.severity === 'high').length;
      const tone = { high: 'critical', medium: 'warning', low: 'neutral' } as const;
      return card('list', 'Safety alerts', concerns.map((item) => ({ text: item.text, tone: tone[item.severity], sources: item.sources })), high ? { status: { label: `${high} high`, tone: 'critical' } } : undefined);
    },
  },
  {
    id: 'latest-vitals',
    title: 'Latest vitals',
    category: 'clinical',
    description: 'Blood pressure, heart rate, respiratory rate, SpO2 with oxygen, temperature and pain; out-of-range ones flagged.',
    topics: ['Vital signs'],
    pages: [{ activity: 'Flowsheets', subtab: 'Vitals' }],
    attention: ({ snapshot }) => (snapshot.latestVitals.some((item) => item.abnormal) ? 'act' : null),
    build: (ctx) => {
      const items: Of<'metricGrid'>['items'] = [];
      const add = (label: string, display: string) => {
        const item = vitalOf(ctx, display);
        if (item) items.push({ label, value: String(item.value), unit: item.unit, abnormal: item.abnormal, at: item.at, sources: [item.id] });
      };
      add('Temperature', 'Temperature');
      add('Heart rate', 'Heart rate');
      const systolic = vitalOf(ctx, 'Systolic BP');
      const diastolic = vitalOf(ctx, 'Diastolic BP');
      if (systolic) items.push({ label: 'Blood pressure', value: diastolic ? `${systolic.value}/${diastolic.value}` : `${systolic.value}`, unit: systolic.unit, abnormal: systolic.abnormal || Boolean(diastolic?.abnormal), at: systolic.at, sources: [systolic.id, ...(diastolic ? [diastolic.id] : [])] });
      const spo2 = vitalOf(ctx, 'SpO2');
      const flow = vitalOf(ctx, 'O2 flow rate');
      if (spo2) items.push({ label: flow?.value ? `SpO2 · ${flow.value} L/min` : 'SpO2 · room air', value: String(spo2.value), unit: '%', abnormal: spo2.abnormal, at: spo2.at, sources: [spo2.id, ...(flow ? [flow.id] : [])] });
      add('Respiratory rate', 'Respiratory rate');
      add('Pain', 'Pain score');
      return card('metricGrid', 'Latest vitals', items);
    },
  },
  {
    id: 'abnormal-labs',
    title: 'Pertinent labs',
    category: 'clinical',
    description: 'Only the labs whose latest value is out of range, with the value before it.',
    topics: ['Lab results'],
    pages: [{ activity: 'Results', subtab: 'All Results' }, { activity: 'Results', subtab: 'Labs' }, { activity: 'Chart Review', subtab: 'Labs' }],
    attention: (ctx) => (ctx.snapshot.detail.labHistory.some((series) => outOfRange(series, latestPoint(series).value) && isNew(ctx, latestPoint(series).at)) ? 'changed' : null),
    build: (ctx) => card('infoRow', 'Pertinent labs', ctx.snapshot.detail.labHistory.filter((series) => outOfRange(series, latestPoint(series).value)).map((series) => {
      const point = latestPoint(series);
      const previous = series.points.at(-2);
      return { label: series.display, value: `${point.value} ${series.unit}`, detail: `${previous ? `was ${previous.value} · ` : ''}${when(ctx, point.at)}`, status: { label: point.value < series.low ? 'Low' : 'High', tone: 'warning' as const }, sources: [point.id] };
    })),
  },
  {
    id: 'test-results',
    title: 'Imaging & tests',
    category: 'clinical',
    description: 'Imaging, micro, pathology and other studies: pending ones first, then results with their impression.',
    topics: ['Imaging & test results', 'Pending tests & results'],
    pages: [{ activity: 'Results' }, { activity: 'Chart Review', subtab: 'Imaging' }, { activity: 'Orders', subtab: 'Order Review' }],
    attention: (ctx) => (ctx.snapshot.detail.reports.some((item) => (item.status === 'final' && isNew(ctx, item.performedAt)) || item.status !== 'final') ? 'changed' : null),
    build: (ctx) => {
      const { reports } = ctx.snapshot.detail;
      const pending = reports.filter((item) => item.status !== 'final');
      const resulted = reports.filter((item) => item.status === 'final').slice(0, Math.max(2, 5 - pending.length));
      return card('infoRow', 'Imaging & tests', [
        ...pending.map((item) => ({ label: item.display, value: 'Pending', detail: capitalize(item.category), status: { label: capitalize(item.status), tone: 'neutral' as const }, sources: [item.id] })),
        ...resulted.map((item) => ({ label: item.display, value: clip(item.impression, 110), detail: `${capitalize(item.category)} · ${when(ctx, item.performedAt)}`, status: item.abnormal ? { label: 'Abnormal', tone: 'warning' as const } : undefined, sources: [item.id] })),
      ]);
    },
  },
  {
    id: 'assessments',
    title: 'Assessments',
    category: 'clinical',
    description: 'The latest finding for each assessment group, abnormal ones first.',
    topics: ['Current symptoms'],
    pages: [{ activity: 'Flowsheets', subtab: 'Shift Assessment' }],
    build: (ctx) => card('infoRow', 'Assessments', [...ctx.snapshot.detail.latestAssessments].sort((a, b) => Number(b.abnormal) - Number(a.abnormal)).slice(0, 8).map((item) => ({ label: item.group, value: item.finding, status: item.abnormal ? { label: 'Abnormal', tone: 'warning' as const } : undefined, sources: [item.id] }))),
  },
  {
    id: 'intake-output',
    title: 'Intake & output',
    category: 'clinical',
    description: 'Intake, output and net balance over the last 24 hours.',
    topics: [],
    pages: [{ activity: 'Flowsheets', subtab: 'Intake/Output' }, { activity: 'Intake/Output' }, { activity: 'Summary', subtab: 'Intake/Output' }],
    build: ({ snapshot }) => {
      const { intakeMl, outputMl, intakeIds, outputIds } = snapshot.detail.intakeOutput;
      if (!intakeMl && !outputMl) return null;
      const net = intakeMl - outputMl;
      return card('metricGrid', 'Intake & output · 24 h', [
        { label: 'Intake', value: String(intakeMl), unit: 'mL', abnormal: false, sources: intakeIds },
        { label: 'Output', value: String(outputMl), unit: 'mL', abnormal: false, sources: outputIds },
        { label: 'Net', value: `${net >= 0 ? '+' : ''}${net}`, unit: 'mL', abnormal: false, sources: [...intakeIds, ...outputIds] },
      ]);
    },
  },

  // ── Treatment & care ──
  {
    id: 'notes-plan',
    title: 'Plan from the notes',
    category: 'treatment',
    description: 'One line per physician and case manager on the plan in their newest note, with who wrote it and when.',
    topics: ['MD progress notes', 'Treatment progress', 'Care plan'],
    pages: [{ activity: 'Notes', subtab: 'Progress' }, { activity: 'Notes', subtab: 'All Notes' }, { activity: 'Summary' }],
    attention: (ctx) => (planNotes(ctx).some((note) => isNew(ctx, note.createdAt)) ? 'changed' : null),
    build: (ctx) => card('list', 'Plan from the notes', planNotes(ctx).map((note) => ({ text: clip(planLine(note.text), 160), details: [`${note.type} · ${note.author} · ${when(ctx, note.createdAt)}`], sources: [note.id] }))),
  },
  {
    id: 'note-highlights',
    title: 'Note highlights',
    category: 'treatment',
    description: 'What the newest clinical notes say, a short paragraph per note.',
    topics: ['MD progress notes'],
    pages: [{ activity: 'Notes' }, { activity: 'Chart Review', subtab: 'Notes' }],
    build: (ctx) => card('textBlock', 'Note highlights', ctx.snapshot.detail.notes.slice(0, 3).map((note) => ({ text: `**${note.type}, ${note.author}** (${when(ctx, note.createdAt)}): ${defaultExcerpt(note.text)}`, sources: [note.id] }))),
  },
  {
    id: 'med-changes',
    title: 'Medication changes',
    category: 'treatment',
    description: 'Discharge prescriptions, medications started or stopped since the first day, and home medications held or changed.',
    topics: ['Medication changes', 'Discharge medications'],
    pages: [{ activity: 'MAR' }, { activity: 'Orders', subtab: 'Home Meds' }, { activity: 'Chart Review', subtab: 'Meds' }],
    attention: (ctx) => (medChanges(ctx).some((item) => item.fresh) ? 'changed' : null),
    build: (ctx) => card('list', 'Medication changes', medChanges(ctx).slice(0, 6).map(({ fresh: _fresh, ...item }) => item)),
  },
  {
    id: 'meds-due',
    title: 'Medications due',
    category: 'treatment',
    description: 'Doses still to give, in time order, overdue ones flagged.',
    topics: ['Current medications'],
    pages: [{ activity: 'MAR', subtab: 'Scheduled' }],
    attention: ({ snapshot }) => (snapshot.detail.administrations.some((item) => item.overdue) ? 'act' : null),
    build: (ctx) => card('infoRow', 'Medications due', ctx.snapshot.detail.administrations.filter((item) => item.status === 'due').map((item) => ({ label: when(ctx, item.scheduledAt), value: `${item.medication} ${item.dose}`, status: item.overdue ? { label: 'Overdue', tone: 'critical' as const } : { label: 'Due', tone: 'neutral' as const }, sources: [item.id] }))),
  },
  {
    id: 'running-infusions',
    title: 'Running infusions',
    category: 'treatment',
    description: 'Continuous infusions and their last documented rate.',
    topics: ['Current medications', 'Treatments & procedures'],
    pages: [{ activity: 'MAR', subtab: 'Continuous' }, { activity: 'Flowsheets', subtab: 'Intake/Output' }, { activity: 'Intake/Output' }],
    build: (ctx) => card('infoRow', 'Running infusions', ctx.snapshot.activeMedications.filter((item) => item.kind === 'continuous').map((item) => {
      const last = lastAdministration(ctx, item.id);
      return { label: item.display, value: last?.dose ?? item.dose, detail: last ? `${capitalize(last.status)} ${when(ctx, last.administeredAt ?? last.scheduledAt)}` : undefined, sources: [item.id, ...(last ? [last.id] : [])] };
    })),
  },
  {
    id: 'prn-medications',
    title: 'PRN medications',
    category: 'treatment',
    description: 'As-needed medications and when each was last given.',
    topics: ['Current medications', 'Current symptoms'],
    pages: [{ activity: 'MAR', subtab: 'PRN' }],
    build: (ctx) => card('list', 'PRN medications', ctx.snapshot.detail.prnMedications.map((item) => {
      const last = lastAdministration(ctx, item.id);
      return { text: `${item.display} · ${item.dose}`, details: [item.frequency, last?.administeredAt ? `Last given ${when(ctx, last.administeredAt)}` : 'Not given yet'], sources: [item.id, ...(last ? [last.id] : [])] };
    })),
  },
  {
    id: 'recent-administrations',
    title: 'Recently given',
    category: 'treatment',
    description: 'The latest doses given, held or changed.',
    topics: ['Current medications'],
    pages: [{ activity: 'MAR', subtab: 'Completed' }, { activity: 'Summary', subtab: 'Given Medications' }],
    build: (ctx) => {
      const recent = ctx.snapshot.detail.administrations.filter((item) => item.administeredAt).sort((a, b) => b.administeredAt!.localeCompare(a.administeredAt!)).slice(0, 6);
      return card('infoRow', 'Recently given', recent.map((item) => ({ label: when(ctx, item.administeredAt!), value: `${item.medication} ${item.dose}`, status: { label: capitalize(item.status), tone: item.status === 'given' ? 'good' as const : 'neutral' as const }, sources: [item.id] })));
    },
  },
  {
    id: 'open-orders',
    title: 'Open orders',
    category: 'treatment',
    description: 'Active and pended orders, urgent ones first.',
    topics: ['Active orders'],
    pages: [{ activity: 'Orders', subtab: 'Active' }, { activity: 'Orders', subtab: 'Order Review' }, { activity: 'Orders', subtab: 'Cosign/Second Sign' }],
    build: ({ snapshot }) => {
      const rank = { STAT: 0, Urgent: 1, Timed: 2, Routine: 3 } as Record<string, number>;
      const open = snapshot.openOrders.filter((item) => item.status !== 'signed-held').sort((a, b) => rank[a.priority] - rank[b.priority]).slice(0, 8);
      return card('infoRow', 'Open orders', open.map((item) => ({
        label: item.category,
        value: item.display,
        status: item.status === 'pended' ? { label: 'Pended', tone: 'warning' as const } : item.priority === 'Routine' ? undefined : { label: item.priority, tone: item.priority === 'STAT' ? 'critical' as const : 'warning' as const },
        sources: [item.id],
      })));
    },
  },
  {
    id: 'held-orders',
    title: 'Held for discharge',
    category: 'discharge',
    description: 'Orders signed and held until the patient leaves.',
    topics: ['Discharge medications'],
    pages: [{ activity: 'Orders', subtab: 'Signed & Held' }],
    build: ({ snapshot }) => card('infoRow', 'Held for discharge', snapshot.openOrders.filter((item) => item.status === 'signed-held').map((item) => ({ label: item.category, value: item.display, sources: [item.id] }))),
  },
  {
    id: 'lines-drains',
    title: 'Lines & drains',
    category: 'treatment',
    description: 'Lines, drains and airways still in place, with their last check.',
    topics: ['Lines, drains & airways'],
    pages: [{ activity: 'Flowsheets', subtab: 'LDA' }, { activity: 'Chart Review', subtab: 'LDAs' }],
    build: ({ snapshot }) => card('infoRow', 'Lines & drains', snapshot.detail.lines.map((item) => ({ label: item.type, value: item.site, detail: [item.detail, item.lastFinding].filter(Boolean).join(' · ') || undefined, sources: [item.id] }))),
  },
  {
    id: 'worklist',
    title: 'Open worklist',
    category: 'treatment',
    description: 'Nursing work still open: unacknowledged orders, panic results, reassessments and documentation, overdue first.',
    topics: ['Active orders'],
    pages: [{ activity: 'Summary', subtab: 'Index' }],
    attention: ({ snapshot }) => (snapshot.detail.openWorklist.some((item) => item.overdue || item.kind === 'panic-result') ? 'act' : null),
    build: ({ snapshot }) => card('checklist', 'Open worklist', [...snapshot.detail.openWorklist].sort((a, b) => Number(b.overdue) - Number(a.overdue)).map((item) => ({ label: item.label, done: false, detail: item.dueAt ? `${item.overdue ? 'Overdue since' : 'Due'} ${shortTime(item.dueAt)}` : undefined, sources: [item.id] }))),
  },
  {
    id: 'care-team',
    title: 'Care team',
    category: 'treatment',
    description: 'Who is following the patient now: physicians, case manager, therapists and nurses.',
    topics: ['Team following patient'],
    pages: [{ activity: 'Teams', subtab: 'Treatment Team' }],
    build: ({ snapshot }) => {
      const order = ['physician', 'case-manager', 'nurse', 'therapist', 'pharmacist'];
      const team = [...snapshot.detail.careTeam].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role));
      return card('infoRow', 'Care team', team.map((item) => ({ label: capitalize(item.role.replace('-', ' ')), value: item.name, sources: [item.id] })));
    },
  },

  // ── Education & support ──
  {
    id: 'education',
    title: 'Teaching & teach-back',
    category: 'education',
    description: 'Teaching documented for the patient and family, newest first; open items still need a return demonstration or teach-back.',
    topics: ['Self-care instructions', 'Warning signs & when to seek help', 'Caregiver & family support'],
    pages: [{ activity: 'Flowsheets', subtab: 'Education' }, { activity: 'Navigators', subtab: 'Discharge' }],
    attention: ({ snapshot }) => (snapshot.detail.education.slice(0, 3).some((item) => item.open) ? 'act' : null),
    build: (ctx) => card('list', 'Teaching & teach-back', ctx.snapshot.detail.education.slice(0, 5).map((item) => ({ text: item.finding, details: [`${item.open ? 'Needs teach-back' : 'Done'} · ${when(ctx, item.at)}`], tone: item.open ? 'warning' as const : 'good' as const, sources: [item.id] }))),
  },
];

// Discharge prescriptions, inpatient starts and stops after the first day, and home medications
// that were held or changed. P_02: "Would be helpful for new meds to be highlighted"
function medChanges(ctx: ModuleContext) {
  const { snapshot } = ctx;
  const firstDay = snapshot.encounter ? new Date(Date.parse(`${snapshot.encounter.startedAt}Z`) + 24 * 36e5).toISOString().slice(0, 19) : '';
  const rx = snapshot.detail.orders.filter((item) => item.category === 'Medications' && /discharge prescription/i.test(item.display) && item.status !== 'discontinued');
  const started = snapshot.detail.medications.filter((item) => item.kind !== 'home' && item.status === 'active' && item.startedAt > firstDay);
  const stopped = snapshot.detail.medications.filter((item) => item.kind !== 'home' && item.status === 'discontinued' && item.endedAt && item.endedAt > firstDay);
  const home = snapshot.detail.homeMedications.filter((item) => item.status !== 'active' || !/^(continued)?$/i.test(snapshot.detail.medications.find((med) => med.id === item.id)?.comment ?? ''));
  const comment = (id: string) => snapshot.detail.medications.find((med) => med.id === id)?.comment ?? '';
  return [
    ...rx.map((item) => ({ text: item.display.replace(/\s*\(discharge prescription\)/i, ''), details: [`Discharge Rx${item.status === 'pended' ? ' · pended' : ''}`, clip(item.detail, 80)], fresh: isNew(ctx, item.orderedAt), sources: [item.id] })),
    ...started.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).map((item) => ({ text: `${item.display} · ${item.dose}`, details: [`Started ${dayOf(item.startedAt)}`, `${item.route} · ${item.frequency}`], fresh: isNew(ctx, item.startedAt), sources: [item.id] })),
    ...stopped.sort((a, b) => b.endedAt!.localeCompare(a.endedAt!)).map((item) => ({ text: `${item.display} · ${item.dose}`, details: [`Stopped ${dayOf(item.endedAt!)}`], fresh: isNew(ctx, item.endedAt), sources: [item.id] })),
    ...home.map((item) => ({ text: `${item.display} · ${item.dose}`, details: [`Home med · ${item.status}`, ...(comment(item.id) ? [clip(comment(item.id), 70)] : [])], fresh: false, sources: [item.id] })),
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
// highest-rated modules for this workflow and stage that have something to show, up to seven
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
  return [...own, ...picks].map((item) => item.component);
}

function renderModule(module: RuleModule, ctx: ModuleContext): UiComponent | null {
  const component = module.build(ctx);
  return component && { ...component, module: module.id, about: module.description, category: module.category };
}
