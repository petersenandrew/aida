import { z } from 'zod';
import type { ModuleIntent } from '@app/contracts/sidebar';
import { uiComponentSchema, type UiComponent } from '@app/sidebar-catalog';
import type { ModelClient } from './model';
import { defaultExcerpt, fallbackView, isQuoted, type ModuleContext } from './modules';
import { researchBrief } from './research';
import { chartForPrompt } from './snapshot';

// The model generates the sidebar: it decides what each module is about and fills it from the chart,
// briefed with what nurses told us they need at this point in their workflow (research.ts). The
// catalog's components are the only fixed part. The server then checks what came back (checkModules)
// and falls back to rule-built modules (modules.ts) when there is no model or the call fails.

const maxModules = 7;
// However many the nurse keeps, the model still adds a couple of its own
const minOwn = 2;

const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';

// When to use each component, so the model picks a shape that fits the answer
const componentGuide = [
  'stat: ONE answer in a small square tile, drawn two to a row. For what the nurse wants at a glance: a yes or no, a count, a date or a level. E.g. title "Discharge order", value "Signed 10:20", caption "Home with home health"; "Milestones", "3 / 5", "Open: education, AVS"; "Oxygen", "Room air", "SpO2 97%". Use 2 or 4 tiles, never 1 or 3, and put them first.',
  'metrics: 2 to 6 numbers drawn as squares two to a row, such as the latest vitals with the 24-hour range as each caption. "abnormal" is true when out of range.',
  'bullets: short lines, each with "detail" saying where and when it came from, e.g. "Case management · 10/31 08:30". For what changed since yesterday, the plan from the latest notes, or what is holding up discharge. Tone "warning" or "critical" for what needs action.',
  'checklist: items done or still open, with "detail" for where each stands. For discharge milestones, services and equipment in place, or bedside checks before the patient leaves.',
  'fields: label and value rows. For pertinent labs with the value before, results with their impression, or medication changes.',
  'alerts: safety concerns ranked high, medium or low.',
  'timeline: timed events with a status, such as doses due or teaching done.',
  'trend: values over time against the normal range. Each series cites only observation ids from vitalHistory or labHistory; the server redraws the points from them.',
  'noteExcerpt: 1 to 3 sentences copied word for word from a note into "excerpt", with "why" it matters now. Quotes are checked. Leave out fullText.',
  'note: one short callout.',
].join('\n');

// The shape of a good answer, with placeholders so the model can't copy facts from it
const example = JSON.stringify({ modules: [
  { type: 'stat', module: 'discharge-order', about: 'Whether the discharge order is signed, when, and the disposition, from the discharge order', title: 'Discharge order', value: 'Signed 10:20', caption: '<disposition from the order>', tone: 'good', changed: true, sources: ['<order id>'] },
  { type: 'bullets', module: 'discharge-barriers', about: 'What could still delay discharge, from open checklist items, pending orders and the newest case management note', title: 'Holding up discharge', items: [{ text: '<specific open item and where it stands>', detail: 'Case management · today 08:30', tone: 'warning', sources: ['<note id>', '<task id>'] }] },
] });

const rules = [
  'Every item\'s "sources" lists the "id" of each chart record that states it, copied exactly from "chart". Leave out any fact you can\'t cite. Never invent values, names, times, ids or plans.',
  '"module" is a short kebab-case id for the topic, like "discharge-barriers". "about" is the question the module answers and where its data comes from, without today\'s values, so it can be regenerated later: e.g. "Whether the discharge order is signed, when, and the disposition, from the discharge order".',
  'Tone: "good" when it is done or in range, "warning" when it needs attention or is still open, "critical" only for something unsafe or urgent (out-of-range vitals, a new problem, a panic result), otherwise "neutral" or "info".',
  'Use the counts in chart.dischargeChecklistSummary as they are; don\'t count records yourself.',
  'Set "changed": true only for records charted after chart.since (the last 24 hours).',
  'Write times like "10/31 08:30", or "today 08:30" on the day of chart.now. Keep drug names, doses and numbers exactly as charted.',
].map((rule) => `- ${rule}`).join('\n');

function viewSystem(ctx: ModuleContext) {
  return [
    'You generate the AI sidebar a hospital nurse sees beside the EHR chart. It is a stack of modules: each answers one question the nurse has right now, drawn as one of the components below and filled only with facts from "chart".',
    '',
    researchBrief(ctx.context, ctx.stage.stage),
    '',
    'How to build it:',
    `- ${maxModules - 2} to ${maxModules} modules in total, most important first, tiles first. Choose the questions from the brief and from what this patient's chart actually shows: what needs action or changed comes before what is routine, and skip a question the chart has nothing new or abnormal for.`,
    '- "nurse.kept" are modules the nurse pinned or locked. Generate each of them first, with the same "module" id and "title", answering its "about" from the current chart. They count toward the total.',
    '- Generate nothing with an id in "nurse.removed" or about the same thing.',
    rules,
    '',
    'Components:',
    componentGuide,
    '',
    `Example of the shape (placeholders, not facts): ${example}`,
    '',
    'Answer with JSON matching the schema.',
  ].join('\n');
}

const viewSchema = z.object({ modules: z.array(uiComponentSchema).min(1).max(maxModules + 2) });

export async function composeView(model: ModelClient, ctx: ModuleContext, hidden: string[], kept: ModuleIntent[]): Promise<UiComponent[]> {
  let modules: UiComponent[];
  try {
    ({ object: { modules } } = await model.generateObject({
      task: 'compose-view',
      system: viewSystem(ctx),
      prompt: JSON.stringify({
        stage: { stage: ctx.stage.stage, rationale: ctx.stage.rationale },
        nurse: { kept, removed: hidden },
        chart: chartForPrompt(ctx.snapshot),
      }),
      schema: viewSchema,
      fallback: () => ({ modules: fallbackView(ctx, hidden, kept) }),
    }));
  } catch (error) {
    if (isAbort(error)) throw error;
    ctx.warnings.push(`compose-view failed (${error instanceof Error ? error.message : String(error)}); showing rule-built modules`);
    modules = fallbackView(ctx, hidden, kept);
  }
  let checked = checkModules(ctx, modules).filter((component) => !hidden.includes(component.module));

  // A kept module the model skipped is generated on its own, so the nurse's pins never vanish
  const missing = kept.filter((intent) => !checked.some((component) => component.module === intent.id));
  if (missing.length) {
    ctx.warnings.push(`compose-view left out kept module(s) ${missing.map((item) => item.id).join(', ')}; generating them one by one`);
    const filled = await Promise.all(missing.map((intent) => composeModule(model, ctx, intent.about, intent)));
    checked = [...checked, ...filled.filter((component): component is UiComponent => component !== null)];
  }

  // Kept modules first in the nurse's order, then the model's own, tiles first, up to the limit
  const keptIds = kept.map((item) => item.id);
  const own = checked.filter((component) => !keptIds.includes(component.module));
  const room = Math.max(minOwn, maxModules - kept.length);
  const ownPicks = own.slice(0, room);
  return [
    ...keptIds.flatMap((id) => checked.filter((component) => component.module === id)),
    ...ownPicks.filter((component) => component.type === 'stat'),
    ...ownPicks.filter((component) => component.type !== 'stat'),
  ];
}

// One module the nurse asked for in their own words, or a kept module the view left out
export async function composeModule(model: ModelClient, ctx: ModuleContext, request: string, intent?: ModuleIntent): Promise<UiComponent | null> {
  try {
    const { object } = await model.generateObject({
      task: intent ? `module:${intent.id}` : 'module:ask',
      system: [
        'You generate one module of the AI sidebar a hospital nurse sees beside the EHR chart, answering "request" with one of the components below, filled only with facts from "chart".',
        '',
        researchBrief(ctx.context, ctx.stage.stage),
        '',
        'How to build it:',
        intent ? `- Use "module" id "${intent.id}" and title "${intent.title}".` : '- If the chart has nothing for the request, say so in a "note".',
        rules,
        '',
        'Components:',
        componentGuide,
        '',
        'Answer with JSON matching the schema.',
      ].join('\n'),
      prompt: JSON.stringify({ request, stage: { stage: ctx.stage.stage, rationale: ctx.stage.rationale }, chart: chartForPrompt(ctx.snapshot) }),
      schema: z.object({ module: uiComponentSchema }),
      // Without a model there is nothing to write a free-form module with; the rules' own modules
      // stand in for kept ones that share their id
      fallback: () => ({ module: (intent && fallbackView(ctx, [], [intent]).find((component) => component.module === intent.id)) || null }) as unknown as { module: UiComponent },
    });
    if (!object.module) return null;
    const [component] = checkModules(ctx, [intent ? { ...object.module, module: intent.id, title: intent.title } : object.module]);
    return component ?? null;
  } catch (error) {
    if (isAbort(error)) throw error;
    ctx.warnings.push(`${intent ? intent.id : 'requested module'} failed (${error instanceof Error ? error.message : String(error)})`);
    return null;
  }
}

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'module';

// What the server checks in every generated module: ids are clean and unique, quotes really are in
// the note, and trend points are the chart's own values. Citations are checked later for every
// module (resolveSources in sources.ts) and flagged when they don't match a record.
function checkModules(ctx: ModuleContext, modules: UiComponent[]): UiComponent[] {
  const notes = new Map(ctx.snapshot.detail.notes.map((note) => [note.id, note]));
  const observations = new Map(
    [...ctx.snapshot.detail.vitalHistory, ...ctx.snapshot.detail.labHistory].flatMap((series) => series.points.map((point) => [point.id, { series, point }] as const)),
  );
  const seen = new Set<string>();
  return modules.flatMap((component): UiComponent[] => {
    let id = slug(component.module);
    for (let n = 2; seen.has(id); n++) id = `${slug(component.module)}-${n}`;
    seen.add(id);
    const base = { ...component, module: id };

    if (base.type === 'noteExcerpt') {
      const items = base.items.flatMap((item) => {
        const note = notes.get(item.noteId);
        if (!note) {
          ctx.warnings.push(`${id}: no note with id ${item.noteId}`);
          return [];
        }
        // A quote that isn't in the note is replaced, so the sidebar never shows words the note doesn't have
        const quoted = isQuoted(note.text, item.excerpt);
        if (!quoted) ctx.warnings.push(`${id}: excerpt from ${note.id} wasn't quoted word for word; used the note's own lines instead`);
        return [{ ...item, excerpt: quoted ? item.excerpt.trim() : defaultExcerpt(note.text), fullText: note.text, sources: [...new Set([note.id, ...item.sources])] }];
      });
      return items.length ? [{ ...base, items }] : [];
    }

    if (base.type === 'trend') {
      // The chart's own points for the observations each series cites, so a line can't be made up
      const series = base.series.flatMap((line) => {
        const cited = line.sources.flatMap((ref) => observations.get(ref) ?? []);
        if (cited.length < 2) {
          ctx.warnings.push(`${id}: dropped "${line.label}", which cited fewer than two observations`);
          return [];
        }
        const { series: source } = cited[0];
        const points = cited.filter((item) => item.series === source).map((item) => item.point).sort((a, b) => a.at.localeCompare(b.at));
        return [{ label: source.display, unit: source.unit, low: source.low, high: source.high, points: points.map(({ at, value }) => ({ at, value })), sources: points.map((point) => point.id) }];
      });
      return series.length ? [{ ...base, series }] : [];
    }

    if ('items' in base && base.items.length === 0) return [];
    return [base];
  });
}
