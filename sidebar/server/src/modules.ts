import { z } from 'zod';
import type { NurseContext } from '@app/contracts';
import { dischargeStageLabels, type ModuleInfo, type StageAssessment } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import type { PatientSnapshot } from './snapshot';

// The sidebar's module library. A module is one card the nurse can see, pin, lock, remove or add:
// a fixed topic drawn as a catalog component. Most are built by rules straight from the chart, so
// their facts and citations are exact. The few marked "ai" are written by the model, with the rule
// build as their fallback. The compose step (composeView.ts) picks and orders modules per page.
// To add a module: add an entry here. Ids are what the sidebar stores, so don't rename them.

export type ModuleContext = {
  snapshot: PatientSnapshot;
  stage: StageAssessment;
  context: NurseContext;
  // Problems worth logging, such as a note excerpt the model didn't quote word for word
  warnings: string[];
};

// Where a module is about the page. Without a subtab it's primary on every sub-tab of the activity.
type Page = { activity: string; subtab?: string };

type AiPart<T> = {
  // What the model is asked to write
  instructions: string;
  input: (ctx: ModuleContext) => unknown;
  output: z.ZodType<T>;
  toComponent: (output: T, ctx: ModuleContext) => UiComponent | null;
};

export type SidebarModule = {
  id: string;
  title: string;
  // What the module shows, for the model choosing modules
  description: string;
  pages: Page[] | 'all';
  // One line on what it would show right now, for the model choosing modules. Empty means nothing to show.
  summary: (ctx: ModuleContext) => string;
  // The rule-built component, or null when there's nothing to show
  build: (ctx: ModuleContext) => UiComponent | null;
  ai?: AiPart<unknown>;
};

const writes = <T,>(part: AiPart<T>) => part as unknown as AiPart<unknown>;

// "2026-10-18T10:30:00" -> "10/18 10:30"
const shortTime = (time: string) => `${time.slice(5, 10).replace('-', '/')} ${time.slice(11, 16)}`;
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

type Of<K extends UiComponent['type']> = Extract<UiComponent, { type: K }>;
type ListType = 'fields' | 'checklist' | 'alerts' | 'timeline' | 'metrics' | 'noteExcerpt';
// A list component, or null when the list is empty. The module id is filled in by renderModule.
function list<K extends ListType>(type: K, title: string, items: Of<K>['items']): UiComponent | null {
  return items.length ? ({ type, module: '', title, items } as unknown as UiComponent) : null;
}

const severityRank = { high: 0, medium: 1, low: 2 } as const;
const vitalOf = ({ snapshot }: ModuleContext, display: string) => snapshot.latestVitals.find((item) => item.display === display);
const latestPoint = (series: PatientSnapshot['detail']['labHistory'][number]) => series.points[series.points.length - 1];
const outOfRange = (series: PatientSnapshot['detail']['labHistory'][number], value: number) => value < series.low || value > series.high;
const trendVitals = ['Heart rate', 'Systolic BP', 'Respiratory rate', 'SpO2', 'Temperature', 'Pain score'];
const trendPoints = 12;

function trendSeries(history: PatientSnapshot['detail']['labHistory']) {
  return history.filter((series) => series.points.length >= 2).map((series) => {
    const points = series.points.slice(-trendPoints);
    return { label: series.display, unit: series.unit, low: series.low, high: series.high, points: points.map(({ at, value }) => ({ at, value })), sources: points.map((point) => point.id) };
  });
}
const changeLine = (series: PatientSnapshot['detail']['labHistory'][number]) => `${series.display} ${series.points[0].value} → ${latestPoint(series).value} ${series.unit}`;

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

// The record ids behind each discharge indicator, so the readiness checklist links to them
function indicatorSources(ctx: ModuleContext, id: string): string[] {
  const { snapshot } = ctx;
  const encounter = snapshot.encounter ? [snapshot.encounter.id] : [];
  switch (id) {
    case 'admission-docs-open': {
      const open = snapshot.detail.openWorklist.filter((item) => item.kind === 'admission-documentation');
      return open.length ? open.map((item) => item.id) : encounter;
    }
    case 'first-day': return encounter;
    case 'vitals-stable': {
      const abnormal = snapshot.latestVitals.filter((item) => item.abnormal);
      return (abnormal.length ? abnormal : snapshot.latestVitals).map((item) => item.id);
    }
    case 'off-iv-therapy': {
      const iv = snapshot.activeMedications.filter((item) => item.kind === 'continuous' || (item.kind !== 'prn' && /\bIV\b/.test(item.route)));
      return (iv.length ? iv : snapshot.activeMedications).map((item) => item.id);
    }
    case 'discharge-order': {
      const order = snapshot.openOrders.find((item) => /discharge patient/i.test(item.display));
      return order ? [order.id] : encounter;
    }
    case 'discharge-date-set': return [snapshot.patient.id];
    case 'checklist-started':
    case 'checklist-complete': return snapshot.tasks.map((item) => item.id);
    default: return [];
  }
}

// Clinical notes: a deterministic excerpt when the model's quote can't be trusted
const normalize = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();
// Splits only where punctuation is followed by a space, so "37.4" or "q6h." stay whole
const sentences = (text: string) => text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).filter(Boolean);
export function defaultExcerpt(text: string) {
  // Prefer the assessment or plan, which is what a nurse usually needs from a note
  const section = text.match(/\b(?:assessment(?:\s*(?:and|&)\s*plan)?|a\/p|plan)\s*[:\-]\s*([\s\S]+)/i);
  return sentences(section ? section[1] : text).slice(0, 2).join(' ');
}
type SnapshotNote = PatientSnapshot['detail']['notes'][number];
const noteHeading = (note: SnapshotNote) => `${note.type} · ${note.author} · ${shortTime(note.createdAt)}`;
const noteItem = (note: SnapshotNote, excerpt: string, why?: string) => ({ noteId: note.id, heading: noteHeading(note), excerpt, why, fullText: note.text, sources: [note.id] });

export const sidebarModules: SidebarModule[] = [
  {
    id: 'page-brief',
    title: 'What matters here',
    description: 'One or two sentences on what to notice or do on the open page.',
    pages: 'all',
    summary: () => 'A short take on the open page',
    build: (ctx) => {
      const facts = pageFacts(ctx);
      const lines = facts.map(({ module }) => module.summary(ctx)).filter(Boolean).slice(0, 2);
      if (lines.length === 0) return null;
      return { type: 'note', module: '', title: 'What matters here', body: `${lines.join('. ')}.`, tone: 'info', sources: facts.slice(0, 2).flatMap(({ component }) => citedIds(component).slice(0, 2)) };
    },
    ai: writes({
      instructions: 'One or two sentences, under 45 words, on what the nurse should notice or do on this page, using only "facts". Tone "warning" only for something to act on now. Put the record ids you used in "sources", never in "body".',
      input: (ctx) => ({ facts: pageFacts(ctx).map(({ module, component }) => ({ module: module.title, ...stripModule(component) })) }),
      output: z.object({ body: z.string(), tone: z.enum(['info', 'warning']), sources: z.array(z.string()) }),
      // Small models sometimes spill JSON, a "Sources:" list or record ids ("carl-1-mar-090") into the
      // text; the rule-built brief is better than that
      toComponent: (output, ctx) => {
        if (/[{}]|"sources"|\bsources?\s*:/i.test(output.body) || /\b[a-z]+-\d+-[a-z]+-[a-z0-9]+\b/i.test(output.body)) {
          ctx.warnings.push('page-brief: model text held stray JSON or record ids; used the rule-built brief');
          return null;
        }
        return { type: 'note', module: '', title: 'What matters here', ...output };
      },
    }),
  },
  {
    id: 'safety-alerts',
    title: 'Safety alerts',
    description: 'Out-of-range vitals and labs, overdue doses, panic results, running infusions, allergies and isolation, ranked by severity.',
    pages: [{ activity: 'Summary' }],
    summary: (ctx) => {
      const concerns = safetyConcerns(ctx);
      return concerns.length ? `${count(concerns.length, 'concern')}: ${concerns.slice(0, 3).map((item) => item.text).join('; ')}` : '';
    },
    build: (ctx) => list('alerts', 'Safety alerts', safetyConcerns(ctx).slice(0, 6)),
    ai: writes({
      // The model only chooses and orders; the wording stays the rules', so it can't invent a finding
      instructions: 'Choose the "concerns" that matter most for this patient now, at most 5, most urgent first, and answer with their "n" numbers.',
      input: (ctx) => ({ concerns: safetyConcerns(ctx).map(({ text, severity }, n) => ({ n, text, severity })), problems: ctx.snapshot.conditions.map((item) => item.display) }),
      output: z.object({ picks: z.array(z.number().int()).max(5) }),
      toComponent: (output, ctx) => {
        const concerns = safetyConcerns(ctx);
        return list('alerts', 'Safety alerts', [...new Set(output.picks)].flatMap((n) => (concerns[n] ? [concerns[n]] : [])));
      },
    }),
  },
  {
    id: 'note-highlights',
    title: 'Note highlights',
    description: 'Quoted passages from clinical notes that matter for the open page, each linking to the full note.',
    pages: [{ activity: 'Notes' }, { activity: 'Chart Review', subtab: 'Notes' }],
    summary: ({ snapshot }) => {
      const [newest] = snapshot.detail.notes;
      return newest ? `${count(snapshot.detail.notes.length, 'note')}; newest ${newest.type} by ${newest.author} at ${shortTime(newest.createdAt)}` : '';
    },
    build: ({ snapshot }) => list('noteExcerpt', 'Note highlights', snapshot.detail.notes.slice(0, 3).map((note) => noteItem(note, defaultExcerpt(note.text)))),
    ai: writes({
      instructions: 'Pick up to 3 notes with what matters most for the nurse on this page (on the MAR, what notes say about medications; on Notes, the plan and open concerns). From each, copy 1 to 3 consecutive sentences word for word into "excerpt", and say in under 15 words why it matters now.',
      input: ({ snapshot }) => ({ notes: snapshot.detail.notes.map(({ id, type, author, createdAt, text }) => ({ id, type, author, createdAt, text })) }),
      output: z.object({ items: z.array(z.object({ noteId: z.string().describe('The note\'s "id".'), excerpt: z.string(), why: z.string() })).max(3) }),
      toComponent: (output, ctx) => {
        const notes = new Map(ctx.snapshot.detail.notes.map((note) => [note.id, note]));
        const items = output.items.flatMap(({ noteId, excerpt, why }) => {
          const note = notes.get(noteId);
          if (!note) {
            ctx.warnings.push(`note-highlights: no note with id ${noteId}`);
            return [];
          }
          // A quote that isn't in the note is replaced, so the sidebar never shows words the note doesn't have
          if (!normalize(note.text).includes(normalize(excerpt))) {
            ctx.warnings.push(`note-highlights: excerpt from ${noteId} wasn't quoted word for word; used the note's own lines instead`);
            return [noteItem(note, defaultExcerpt(note.text), why)];
          }
          return [noteItem(note, excerpt.trim(), why)];
        });
        return list('noteExcerpt', 'Note highlights', items);
      },
    }),
  },
  {
    id: 'latest-vitals',
    title: 'Latest vitals',
    description: 'Heart rate, blood pressure, respiratory rate and SpO2, out-of-range ones flagged.',
    pages: [{ activity: 'Flowsheets', subtab: 'Vitals' }, { activity: 'Summary' }],
    summary: ({ snapshot }) => {
      if (snapshot.latestVitals.length === 0) return '';
      const abnormal = snapshot.latestVitals.filter((item) => item.abnormal);
      return abnormal.length ? `Out of range: ${abnormal.map((item) => `${item.display} ${item.value} ${item.unit}`).join(', ')}` : 'All latest vitals in range';
    },
    build: (ctx) => {
      const items: Of<'metrics'>['items'] = [];
      const add = (label: string, display: string) => {
        const item = vitalOf(ctx, display);
        if (item) items.push({ label, value: `${item.value} ${item.unit}`, abnormal: item.abnormal, sources: [item.id] });
      };
      add('HR', 'Heart rate');
      const systolic = vitalOf(ctx, 'Systolic BP');
      const diastolic = vitalOf(ctx, 'Diastolic BP');
      if (systolic) items.push({ label: 'BP', value: diastolic ? `${systolic.value}/${diastolic.value} ${systolic.unit}` : `${systolic.value} ${systolic.unit}`, abnormal: systolic.abnormal || Boolean(diastolic?.abnormal), sources: [systolic.id, ...(diastolic ? [diastolic.id] : [])] });
      add('RR', 'Respiratory rate');
      add('SpO2', 'SpO2');
      return list('metrics', 'Latest vitals', items);
    },
  },
  {
    id: 'vital-trends',
    title: 'Vital trends',
    description: 'Vital signs over the stay as small charts against their normal range.',
    pages: [{ activity: 'Flowsheets', subtab: 'Vitals' }, { activity: 'Results', subtab: 'Graph' }],
    summary: ({ snapshot }) => snapshot.detail.vitalHistory.filter((series) => trendVitals.includes(series.display) && series.points.length >= 2).slice(0, 3).map(changeLine).join('; '),
    build: ({ snapshot }) => {
      const series = trendSeries(snapshot.detail.vitalHistory.filter((item) => trendVitals.includes(item.display)));
      return series.length ? { type: 'trend', module: '', title: 'Vital trends', series } : null;
    },
  },
  {
    id: 'abnormal-labs',
    title: 'Abnormal labs',
    description: 'The latest lab results outside their normal range.',
    pages: [{ activity: 'Results', subtab: 'All Results' }, { activity: 'Results', subtab: 'Labs' }, { activity: 'Chart Review', subtab: 'Labs' }],
    summary: ({ snapshot }) => snapshot.detail.labHistory.filter((series) => outOfRange(series, latestPoint(series).value)).slice(0, 4).map((series) => `${series.display} ${latestPoint(series).value} ${series.unit}`).join(', '),
    build: ({ snapshot }) => list('fields', 'Abnormal labs', snapshot.detail.labHistory.filter((series) => outOfRange(series, latestPoint(series).value)).map((series) => {
      const point = latestPoint(series);
      return { label: series.display, value: `${point.value} ${series.unit} (${point.value < series.low ? 'low' : 'high'}) · ${shortTime(point.at)}`, sources: [point.id] };
    })),
  },
  {
    id: 'lab-trends',
    title: 'Lab trends',
    description: 'Labs drawn more than once as small charts, abnormal ones first.',
    pages: [{ activity: 'Results', subtab: 'Labs' }, { activity: 'Results', subtab: 'Graph' }],
    summary: ({ snapshot }) => snapshot.detail.labHistory.filter((series) => series.points.length >= 2).slice(0, 3).map(changeLine).join('; '),
    build: ({ snapshot }) => {
      const repeated = snapshot.detail.labHistory.filter((series) => series.points.length >= 2);
      const ordered = [...repeated].sort((a, b) => Number(outOfRange(b, latestPoint(b).value)) - Number(outOfRange(a, latestPoint(a).value)));
      const series = trendSeries(ordered).slice(0, 4);
      return series.length ? { type: 'trend', module: '', title: 'Lab trends', series } : null;
    },
  },
  {
    id: 'pending-results',
    title: 'Pending results',
    description: 'Labs, imaging and studies ordered but not yet final.',
    pages: [{ activity: 'Results' }, { activity: 'Orders', subtab: 'Order Review' }],
    summary: ({ snapshot }) => (snapshot.detail.pendingResults.length ? `${count(snapshot.detail.pendingResults.length, 'result')} pending: ${snapshot.detail.pendingResults.slice(0, 3).map((item) => item.display).join(', ')}` : ''),
    build: ({ snapshot }) => list('fields', 'Pending results', snapshot.detail.pendingResults.map((item) => ({ label: capitalize(item.category), value: `${item.display} (${item.status})`, sources: [item.id] }))),
  },
  {
    id: 'meds-due',
    title: 'Medications due',
    description: 'Doses still to give, in time order, overdue ones flagged.',
    pages: [{ activity: 'MAR', subtab: 'Scheduled' }, { activity: 'Summary' }],
    summary: ({ snapshot }) => {
      const due = snapshot.detail.administrations.filter((item) => item.status === 'due');
      const overdue = due.filter((item) => item.overdue).length;
      return due.length ? `${count(due.length, 'dose')} due${overdue ? `, ${overdue} overdue` : ''}; next ${due[0].medication} at ${shortTime(due[0].scheduledAt)}` : '';
    },
    build: ({ snapshot }) => list('timeline', 'Medications due', snapshot.detail.administrations.filter((item) => item.status === 'due').map((item) => ({ at: item.scheduledAt, text: `${item.medication} ${item.dose}`, status: item.overdue ? 'overdue' as const : 'due' as const, sources: [item.id] }))),
  },
  {
    id: 'running-infusions',
    title: 'Running infusions',
    description: 'Continuous infusions and their last documented rate.',
    pages: [{ activity: 'MAR', subtab: 'Continuous' }, { activity: 'Flowsheets', subtab: 'Intake/Output' }, { activity: 'Intake/Output' }],
    summary: ({ snapshot }) => snapshot.activeMedications.filter((item) => item.kind === 'continuous').map((item) => `${item.display} ${item.dose}`).join(', '),
    build: (ctx) => list('fields', 'Running infusions', ctx.snapshot.activeMedications.filter((item) => item.kind === 'continuous').map((item) => {
      const last = lastAdministration(ctx, item.id);
      return { label: item.display, value: last ? `${last.dose} · ${last.status} ${shortTime(last.administeredAt ?? last.scheduledAt)}` : item.dose, sources: [item.id, ...(last ? [last.id] : [])] };
    })),
  },
  {
    id: 'prn-medications',
    title: 'PRN medications',
    description: 'As-needed medications and when each was last given.',
    pages: [{ activity: 'MAR', subtab: 'PRN' }],
    summary: ({ snapshot }) => (snapshot.detail.prnMedications.length ? `${count(snapshot.detail.prnMedications.length, 'PRN order')}: ${snapshot.detail.prnMedications.map((item) => item.display).join(', ')}` : ''),
    build: (ctx) => list('fields', 'PRN medications', ctx.snapshot.detail.prnMedications.map((item) => {
      const last = lastAdministration(ctx, item.id);
      const given = last?.administeredAt ? `last given ${shortTime(last.administeredAt)}` : 'not given yet';
      return { label: item.display, value: `${item.dose} ${item.frequency} · ${given}`, sources: [item.id, ...(last ? [last.id] : [])] };
    })),
  },
  {
    id: 'recent-administrations',
    title: 'Recently given',
    description: 'The latest doses given, held or changed.',
    pages: [{ activity: 'MAR', subtab: 'Completed' }],
    summary: ({ snapshot }) => {
      const last = snapshot.detail.administrations.filter((item) => item.administeredAt).at(-1);
      return last ? `Last: ${last.medication} ${last.status} at ${shortTime(last.administeredAt!)}` : '';
    },
    build: ({ snapshot }) => {
      const recent = snapshot.detail.administrations.filter((item) => item.administeredAt).sort((a, b) => b.administeredAt!.localeCompare(a.administeredAt!)).slice(0, 6);
      return list('timeline', 'Recently given', recent.map((item) => ({ at: item.administeredAt!, text: `${item.medication} ${item.dose} · ${item.status}`, status: item.status === 'given' ? 'done' as const : 'info' as const, sources: [item.id] })));
    },
  },
  {
    id: 'open-orders',
    title: 'Open orders',
    description: 'Active and pended orders, urgent ones first.',
    pages: [{ activity: 'Orders', subtab: 'Active' }, { activity: 'Orders', subtab: 'Order Review' }, { activity: 'Orders', subtab: 'Cosign/Second Sign' }],
    summary: ({ snapshot }) => {
      const open = snapshot.openOrders.filter((item) => item.status !== 'signed-held');
      const urgent = open.filter((item) => item.priority !== 'Routine').length;
      return open.length ? `${count(open.length, 'open order')}${urgent ? `, ${urgent} not routine` : ''}` : '';
    },
    build: ({ snapshot }) => {
      const rank = { STAT: 0, Urgent: 1, Timed: 2, Routine: 3 } as Record<string, number>;
      const open = snapshot.openOrders.filter((item) => item.status !== 'signed-held').sort((a, b) => rank[a.priority] - rank[b.priority]).slice(0, 8);
      return list('fields', 'Open orders', open.map((item) => ({ label: `${item.category}${item.priority === 'Routine' ? '' : ` · ${item.priority}`}`, value: `${item.display}${item.status === 'pended' ? ' (pended)' : ''}`, sources: [item.id] })));
    },
  },
  {
    id: 'held-orders',
    title: 'Held for discharge',
    description: 'Orders signed and held until the patient leaves.',
    pages: [{ activity: 'Orders', subtab: 'Signed & Held' }, { activity: 'Navigators', subtab: 'Discharge' }],
    summary: ({ snapshot }) => {
      const held = snapshot.openOrders.filter((item) => item.status === 'signed-held');
      return held.length ? `${count(held.length, 'order')} signed and held` : '';
    },
    build: ({ snapshot }) => list('fields', 'Held for discharge', snapshot.openOrders.filter((item) => item.status === 'signed-held').map((item) => ({ label: item.category, value: item.display, sources: [item.id] }))),
  },
  {
    id: 'intake-output',
    title: 'Intake & output',
    description: 'Intake, output and net balance over the last 24 hours.',
    pages: [{ activity: 'Flowsheets', subtab: 'Intake/Output' }, { activity: 'Intake/Output' }],
    summary: ({ snapshot }) => {
      const { intakeMl, outputMl } = snapshot.detail.intakeOutput;
      return intakeMl || outputMl ? `24 h net ${intakeMl - outputMl >= 0 ? '+' : ''}${intakeMl - outputMl} mL` : '';
    },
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
    description: 'The latest finding for each assessment group, abnormal ones first.',
    pages: [{ activity: 'Flowsheets', subtab: 'Shift Assessment' }],
    summary: ({ snapshot }) => {
      const abnormal = snapshot.detail.latestAssessments.filter((item) => item.abnormal);
      return snapshot.detail.latestAssessments.length ? (abnormal.length ? `Abnormal: ${abnormal.map((item) => item.group).join(', ')}` : 'All assessments within defined limits') : '';
    },
    build: ({ snapshot }) => list('fields', 'Assessments', [...snapshot.detail.latestAssessments].sort((a, b) => Number(b.abnormal) - Number(a.abnormal)).slice(0, 8).map((item) => ({ label: `${item.abnormal ? '⚠ ' : ''}${item.group}`, value: item.finding, sources: [item.id] }))),
  },
  {
    id: 'lines-drains',
    title: 'Lines & drains',
    description: 'Lines, drains and airways still in place, with their last check.',
    pages: [{ activity: 'Flowsheets', subtab: 'LDA' }, { activity: 'Chart Review', subtab: 'LDAs' }],
    summary: ({ snapshot }) => snapshot.detail.lines.map((item) => `${item.type} (${item.site})`).join(', '),
    build: ({ snapshot }) => list('fields', 'Lines & drains', snapshot.detail.lines.map((item) => ({ label: item.type, value: `${item.site} · ${item.detail}${item.lastFinding ? ` · ${item.lastFinding}` : ''}`, sources: [item.id] }))),
  },
  {
    id: 'discharge-checklist',
    title: 'Discharge checklist',
    description: 'Discharge tasks, open ones first.',
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }],
    summary: ({ snapshot }) => {
      const open = snapshot.tasks.filter((item) => !item.completed).length;
      return snapshot.tasks.length ? `${snapshot.tasks.length - open} of ${snapshot.tasks.length} discharge tasks done` : '';
    },
    build: ({ snapshot }) => list('checklist', 'Discharge checklist', [...snapshot.tasks].sort((a, b) => Number(a.completed) - Number(b.completed)).map((item) => ({ label: item.label, done: item.completed, sources: [item.id] }))),
  },
  {
    id: 'discharge-readiness',
    title: 'Discharge readiness',
    description: 'The discharge stage and each readiness indicator, met or not, with its evidence.',
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }],
    summary: ({ stage }) => `Stage ${stage.stage}: ${stage.indicators.filter((item) => item.met).length} of ${stage.indicators.length} indicators met`,
    build: (ctx) => list('checklist', `Discharge readiness · ${dischargeStageLabels[ctx.stage.stage]}`, ctx.stage.indicators.map((item) => ({ label: item.label, done: item.met, detail: item.evidence, sources: indicatorSources(ctx, item.id) }))),
  },
  {
    id: 'follow-ups',
    title: 'Follow-up & services',
    description: 'Booked appointments and the referrals, home services and equipment being arranged, with their status.',
    pages: [{ activity: 'Navigators', subtab: 'Discharge' }, { activity: 'Chart Review', subtab: 'Referrals' }, { activity: 'Teams', subtab: 'Care Team' }],
    summary: ({ snapshot }) => (snapshot.detail.followUps.length ? `${count(snapshot.detail.followUps.length, 'follow-up or service')}: ${snapshot.detail.followUps.slice(0, 3).map((item) => item.label).join(', ')}` : ''),
    build: ({ snapshot }) => list('fields', 'Follow-up & services', snapshot.detail.followUps.map((item) => ({ label: item.label, value: item.detail, sources: [item.id] }))),
  },
  {
    id: 'education',
    title: 'Teaching & teach-back',
    description: 'Teaching documented for the patient and family, newest first; open items still need a return demonstration or teach-back.',
    pages: [{ activity: 'Flowsheets', subtab: 'Education' }, { activity: 'Navigators', subtab: 'Discharge' }],
    summary: ({ snapshot }) => {
      const open = snapshot.detail.education.filter((item) => item.open).length;
      return snapshot.detail.education.length ? `${count(snapshot.detail.education.length, 'teaching record')}${open ? `, ${open} not yet mastered` : ''}` : '';
    },
    build: ({ snapshot }) => list('timeline', 'Teaching & teach-back', snapshot.detail.education.slice(0, 6).map((item) => ({ at: item.at, text: item.finding, status: item.open ? 'due' as const : 'done' as const, sources: [item.id] }))),
  },
  {
    id: 'allergies-code',
    title: 'Allergies & code status',
    description: 'Allergies, code status and isolation.',
    pages: [{ activity: 'Navigators', subtab: 'Admission' }, { activity: 'Summary' }],
    summary: ({ snapshot }) => `Allergies: ${snapshot.patient.allergies.join(', ') || 'none recorded'}; ${snapshot.patient.codeStatus}`,
    build: ({ snapshot }) => list('fields', 'Allergies & code status', [
      { label: 'Allergies', value: snapshot.patient.allergies.join(', ') || 'None recorded', sources: [snapshot.patient.id] },
      { label: 'Code status', value: snapshot.patient.codeStatus, sources: [snapshot.patient.id] },
      { label: 'Isolation', value: snapshot.patient.isolation || 'None', sources: [snapshot.patient.id] },
    ]),
  },
  {
    id: 'problems',
    title: 'Active problems',
    description: 'The active problem list, principal problem first.',
    pages: [{ activity: 'Navigators', subtab: 'Admission' }, { activity: 'Chart Review', subtab: 'Encounters' }],
    summary: ({ snapshot }) => snapshot.conditions.map((item) => item.display).slice(0, 3).join(', '),
    build: ({ snapshot }) => list('fields', 'Active problems', [...snapshot.conditions].sort((a, b) => Number(b.principal) - Number(a.principal)).map((item) => ({ label: item.principal ? 'Principal' : 'Active', value: item.display, sources: [item.id] }))),
  },
  {
    id: 'care-team',
    title: 'Care team',
    description: 'Who is caring for the patient now.',
    pages: [{ activity: 'Teams', subtab: 'Treatment Team' }],
    summary: ({ snapshot }) => snapshot.detail.careTeam.map((item) => item.name).join(', '),
    build: ({ snapshot }) => list('fields', 'Care team', snapshot.detail.careTeam.map((item) => ({ label: capitalize(item.role.replace('-', ' ')), value: item.name, sources: [item.id] }))),
  },
  {
    id: 'worklist',
    title: 'Open worklist',
    description: 'Nursing work still open: unacknowledged orders, panic results, reassessments and documentation, overdue first.',
    pages: [{ activity: 'Summary' }],
    summary: ({ snapshot }) => {
      const open = snapshot.detail.openWorklist;
      const overdue = open.filter((item) => item.overdue).length;
      return open.length ? `${count(open.length, 'open item')}${overdue ? `, ${overdue} overdue` : ''}` : '';
    },
    build: ({ snapshot }) => list('checklist', 'Open worklist', [...snapshot.detail.openWorklist].sort((a, b) => Number(b.overdue) - Number(a.overdue)).map((item) => ({ label: item.label, done: false, detail: item.dueAt ? `${item.overdue ? 'Overdue since' : 'Due'} ${shortTime(item.dueAt)}` : undefined, sources: [item.id] }))),
  },
  {
    id: 'home-medications',
    title: 'Home medications',
    description: 'What the patient takes at home.',
    pages: [{ activity: 'Chart Review', subtab: 'Meds' }],
    summary: ({ snapshot }) => (snapshot.detail.homeMedications.length ? count(snapshot.detail.homeMedications.length, 'home medication') : ''),
    build: ({ snapshot }) => list('fields', 'Home medications', snapshot.detail.homeMedications.map((item) => ({ label: item.display, value: `${item.dose} ${item.frequency}${item.status === 'active' ? '' : ` · ${item.status}`}`, sources: [item.id] }))),
  },
];

const byId = new Map(sidebarModules.map((module) => [module.id, module]));
export const findModule = (id: string) => byId.get(id);

// Summary pulls from everywhere, so every module counts as about it
export function isPrimary(module: SidebarModule, context: NurseContext) {
  return module.pages === 'all' || context.activity === 'Summary' || listedFor(module, context);
}

// Rule-built modules that list this page explicitly (on Summary, the ones listed for Summary)
export function listedFor(module: SidebarModule, context: NurseContext) {
  return module.pages !== 'all' && module.pages.some((page) => page.activity === context.activity && (!page.subtab || page.subtab === context.subtab));
}

// The page's own facts, as built components: what the page brief is written from
function pageFacts(ctx: ModuleContext) {
  return sidebarModules.filter((module) => !module.ai && listedFor(module, ctx.context)).flatMap((module) => {
    const component = module.build(ctx);
    return component ? [{ module, component }] : [];
  });
}

function stripModule(component: UiComponent) {
  const { module: _module, ...rest } = component;
  return rest;
}

function citedIds(component: UiComponent): string[] {
  if ('items' in component) return (component.items as { sources: string[] }[]).flatMap((item) => item.sources);
  if ('series' in component) return component.series.flatMap((item) => item.sources);
  return component.sources;
}

// A module's component from the model's output when there is one, otherwise from the rules
export function renderModule(module: SidebarModule, ctx: ModuleContext, output?: unknown): UiComponent | null {
  const component = (module.ai && output != null ? module.ai.toComponent(output, ctx) : null) ?? module.build(ctx);
  return component && { ...component, module: module.id };
}

// The modules the add picker offers: those with something to show, the open page's first
export function moduleInfo(ctx: ModuleContext): ModuleInfo[] {
  const available = sidebarModules.filter((module) => module.summary(ctx));
  const info = available.map((module) => ({ id: module.id, title: module.title, primary: isPrimary(module, ctx.context) && module.pages !== 'all', home: module.pages === 'all' ? null : [module.pages[0].activity, module.pages[0].subtab].filter(Boolean).join(' › ') }));
  return [...info.filter((item) => item.primary), ...info.filter((item) => !item.primary)];
}
