import { zodSchema } from 'ai';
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

const maxModules = 6;
// However many the nurse keeps, the model still adds a couple of its own
const minOwn = 2;

const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';

// When to use each component, so the model picks a shape that fits the answer
const componentGuide = [
  'stat: ONE answer in a small square tile, drawn two to a row. For what the nurse wants at a glance: a yes or no, a count, a date or a level. "value" at most 12 characters, "caption" at most 6 words. E.g. title "Discharge order", value "Signed 10:20", caption "Home with home health"; "Checklist", "9 / 16", "7 open before 13:00"; "Oxygen", "Room air", "SpO2 97%". Use 2 or 4 tiles, never 1 or 3, and put them first.',
  'metrics: 2 to 6 numbers drawn as squares two to a row, such as the latest vitals with the 24-hour range as each caption. "abnormal" is true when out of range.',
  'bullets: short lines, each with "detail" saying where and when it came from, e.g. "Case management · 10/31 08:30". For what changed since yesterday, the plan from the latest notes, or what is holding up discharge. Tone "warning" or "critical" for what needs action.',
  'checklist: items done or still open, with "detail" for where each stands. For discharge milestones, services and equipment in place, or bedside checks before the patient leaves.',
  'fields: label and value rows. For pertinent labs with the value before, results with their impression, or medication changes.',
  'alerts: safety concerns ranked high, medium or low.',
  'timeline: timed events with a status, such as doses due or teaching done.',
  'trend: values over time against the normal range. Each series cites only observation ids from vitalHistory or labHistory; the server redraws the points from them.',
  'noteExcerpt: the notes that matter, each with 1 to 3 sentences copied word for word into "excerpt", "heading" as "<note type> · <author> · <time>", and "why" it matters now in under 12 words. Quotes are checked. Leave out fullText.',
  'note: one short callout.',
].join('\n');

// The exact JSON shape of every component, from the catalog. The model answers in plain JSON rather
// than schema-constrained output (the union of every component is too large for Anthropic's
// structured-output grammar), so it needs the shapes spelled out; each module is checked afterwards.
let shapes: Promise<string> | undefined;
function componentShapes() {
  shapes ??= Promise.all((uiComponentSchema.options as z.ZodTypeAny[]).map(async (option) => {
    const { $schema: _schema, additionalProperties: _extra, ...shape } = await zodSchema(option).jsonSchema as Record<string, unknown>;
    return JSON.stringify(shape).replace(/,?"additionalProperties":false/g, '');
  })).then((list) => list.join('\n'));
  return shapes;
}

// The shape of a good answer, with placeholders so the model can't copy facts from it
const example = JSON.stringify({ modules: [
  { type: 'stat', module: 'discharge-order', about: 'Is the discharge order signed, when, and to where', title: 'Discharge order', value: 'Signed 10:20', caption: '<disposition, a few words>', tone: 'good', sources: ['<order id>'] },
  { type: 'bullets', module: 'discharge-barriers', about: 'What could still delay discharge', title: 'Blockers', items: [{ text: '<item>: <where it stands, a few words>', detail: 'Case management · today 08:30', tone: 'warning', sources: ['<note id>'] }] },
] });

const rules = [
  'Every item\'s "sources" lists the "id" of each chart record that states it, copied exactly from "chart". Leave out any fact you can\'t cite. Never invent values, names, times, ids or plans.',
  '"module" is a short kebab-case id for the topic, like "discharge-barriers". "about" is the question the module answers, in under 12 words and without today\'s values, so it can be regenerated later: e.g. "Is the discharge order signed, when, and to where".',
  'Tone: "good" when it is done or in range, "warning" when it needs attention or is still open, "critical" only for something unsafe or urgent (out-of-range vitals, a new problem, a panic result). Otherwise "neutral" on a stat tile, "info" on bullets and notes.',
  'Use the counts in chart.dischargeChecklistSummary as they are; don\'t count records yourself.',
  'Pertinent only: abnormal results and things to act on, not normal ones, unless normal is the answer the nurse is waiting for.',
  'The patient header already shows name, age, allergies, code status and admit date; don\'t spend a module on them unless they matter right now.',
  'Leave out "changed": the server marks what is new to this nurse.',
  'Write times like "10/31 08:30", or "today 08:30" on the day of chart.now. Keep drug names, doses and numbers exactly as charted.',
].map((rule) => `- ${rule}`).join('\n');

// The same for every patient and tab, so it caches with the chart that follows it. What changes per
// tab (the research brief) comes after the chart, in viewPrompt.
async function viewSystem() {
  return [
    'You generate the AI sidebar a hospital nurse sees beside the EHR chart. It is a stack of modules: each answers one question the nurse has right now, drawn as one of the components below and filled only with facts from "chart". The user message gives the chart, then a brief from co-design sessions with nurses on what they want to see on the tab they have open, then the nurse\'s own pinned and removed modules.',
    '',
    'How to build it:',
    `- ${maxModules - 2} to ${maxModules} modules in total, tiles first, then the most important card. Build what the brief's task for this tab asks for, filled from what this patient's chart actually shows. Skip a module the chart has nothing for; never pad with general facts.`,
    '- Easy to scan: titles of 1 to 3 words. Each line under 12 words, the fact first ("Commode delivery: not confirmed", not "The vendor has not yet confirmed the delivery window for the commode"). At most 5 items per list. Use "detail" only for who and when. Never say the same fact in two modules.',
    '- Cite the one or two records that state each fact most directly, not every related record.',
    '- "nurse.kept" are modules the nurse pinned or locked. Generate each of them first, with the same "module" id and "title", answering its "about" from the current chart. They count toward the total.',
    '- Generate nothing with an id in "nurse.removed" or about the same thing.',
    rules,
    '',
    'Components, when to use each:',
    componentGuide,
    '',
    'Their exact JSON shapes:',
    await componentShapes(),
    '',
    `Example of the answer's shape (placeholders, not facts): ${example}`,
    '',
    'Answer with only a JSON object {"modules": [...]}, each module matching one of the shapes above. No text before or after it.',
  ].join('\n');
}

// Loose on purpose: each module is checked on its own below, so one malformed module is dropped
// instead of failing the whole view
const viewSchema = z.object({ modules: z.array(z.unknown()).min(1) });

// The modules that match a catalog component; the rest are logged and dropped
function parseModules(ctx: ModuleContext, raw: unknown[]): UiComponent[] {
  return raw.flatMap((item, index) => {
    // A tile's plain tone is "neutral" where other components say "info"; the model mixes them up
    const tile = item as { type?: unknown; tone?: unknown };
    const parsed = uiComponentSchema.safeParse(tile?.type === 'stat' && tile.tone === 'info' ? { ...tile, tone: 'neutral' } : item);
    if (parsed.success) return [parsed.data];
    const name = (item as { module?: unknown })?.module ?? `#${index + 1}`;
    ctx.warnings.push(`dropped module ${String(name)}: ${parsed.error.issues.slice(0, 2).map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ')}`);
    return [];
  });
}

// onModule gets each module as soon as the model has written it and it passes the checks, so the
// sidebar can show it before the rest are done. The returned list, checked again as a whole, is final.
export async function composeView(model: ModelClient, ctx: ModuleContext, hidden: string[], kept: ModuleIntent[], onModule?: (component: UiComponent) => void): Promise<UiComponent[]> {
  const keptIds = kept.map((item) => item.id);
  const room = Math.max(minOwn, maxModules - kept.length);
  const streamed: UiComponent[] = [];
  // The whole answer is checked again at the end, which logs its warnings; these would repeat them
  const quiet: ModuleContext = { ...ctx, warnings: [] };
  const onItem = onModule && ((item: unknown) => {
    const [parsed] = parseModules(quiet, [item]);
    const [component] = parsed ? checkModules(quiet, [parsed]) : [];
    if (!component || hidden.includes(component.module) || streamed.some((shown) => shown.module === component.module)) return;
    if (!keptIds.includes(component.module) && streamed.filter((shown) => !keptIds.includes(shown.module)).length >= room) return;
    streamed.push(component);
    onModule(component);
  });
  let modules: UiComponent[];
  try {
    const { object } = await model.generateObject({
      task: 'compose-view',
      system: await viewSystem(),
      // The chart is the same on every tab, so it's cached and the next tab only pays for the brief
      cachedPrefix: JSON.stringify({ chart: chartForPrompt(ctx.snapshot) }),
      prompt: [
        'Brief for this tab:',
        researchBrief(ctx.context, ctx.stage.stage),
        '',
        JSON.stringify({ stage: { stage: ctx.stage.stage, rationale: ctx.stage.rationale }, nurse: { kept, removed: hidden } }),
      ].join('\n'),
      schema: viewSchema,
      format: 'json-text',
      // Low effort: the brief says what to build, so deep thinking adds time, not quality
      effort: 'low',
      onItem,
      fallback: () => ({ modules: fallbackView(ctx, hidden, kept) }),
    });
    modules = parseModules(ctx, object.modules);
    if (modules.length === 0) throw new Error('no module matched a catalog component');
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
  const own = checked.filter((component) => !keptIds.includes(component.module));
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
        'Components, when to use each:',
        componentGuide,
        '',
        'Their exact JSON shapes:',
        await componentShapes(),
        '',
        'Answer with only a JSON object {"module": {...}} matching one of the shapes above. No text before or after it.',
      ].join('\n'),
      cachedPrefix: JSON.stringify({ chart: chartForPrompt(ctx.snapshot) }),
      prompt: JSON.stringify({ request, stage: { stage: ctx.stage.stage, rationale: ctx.stage.rationale } }),
      schema: z.object({ module: z.unknown() }),
      format: 'json-text',
      effort: 'low',
      // Without a model there is nothing to write a free-form module with; the rules' own modules
      // stand in for kept ones that share their id
      fallback: () => ({ module: (intent && fallbackView(ctx, [], [intent]).find((component) => component.module === intent.id)) || null }),
    });
    if (!object.module) return null;
    const [parsed] = parseModules(ctx, [object.module]);
    if (!parsed) return null;
    const [component] = checkModules(ctx, [intent ? { ...parsed, module: intent.id, title: intent.title } : parsed]);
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
