import { z } from 'zod';
import type { ModuleIntent } from '@app/contracts/sidebar';
import { uiComponentSchema, type UiComponent } from '@app/sidebar-catalog';
import type { ModelClient } from './model';
import { fallbackView, type ModuleContext } from './modules';
import { researchBrief } from './research';
import { chartForPrompt, promptJson } from './snapshot';

// The model generates the sidebar: it decides what each module is about and fills it from the chart,
// briefed with what nurses told us they need at this point in their workflow (research.ts). The
// catalog's components are the only fixed part. The server then checks what came back (checkModules)
// and falls back to rule-built modules (modules.ts) when there is no model or the call fails.

const maxModules = 6;
// However many the nurse keeps, the model still adds a couple of its own
const minOwn = 2;
// Fewer of the model's own modules than this, and rule-built ones are added
const minOwnUsable = 4;

const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';

// When to use each component, so the model picks a shape that fits the answer. These follow the
// design team's component rules.
const componentGuide = [
  'infoRow: label and value rows with the same fields on every row, for scanning facts that share attributes: the discharge plan (estimated discharge, destination, discharge order, equipment), pertinent labs with the value before as "detail", orders, lines. "status" draws a colored dot and word under the value, e.g. {"label": "Delivered", "tone": "good"}. Write "Not available" when a needed value is missing.',
  'list: several related points under one topic, one point per item, bullets unless order matters. For current medications (text "Acetaminophen · 500 mg tablet", details ["Dose: 1,000 mg · Oral", "Every 8 hours"]), blockers, or the plan from the notes. Tone "warning" or "critical" colors the bullet for what needs action.',
  'metricGrid: 2 to 6 key values as tiles, such as the latest vitals or the labs being watched. "value" is the number alone and "unit" its unit; leave out "at": the server takes it from the reading cited. Don\'t add an empty tile to even out the count.',
  'textBlock: 1 to 4 short paragraphs of connected information, main message first, e.g. what changed since yesterday: "The latest temperature changed from **37.8 °C to 37.2 °C**." Bold the key values with **double asterisks**. Use a list instead when the points are independent.',
  'checklist: actionable to-dos, one clear action each, with "detail" for the owner, deadline or when it was done. For discharge tasks, services to arrange, or checks before the patient leaves.',
  'tracker: 3 to 6 steps in a real order, each done, current or pending, with "status" ("Completed", "Started", "Not started") and "at" when known. For discharge milestones or a process that moves through stages. Mark "planned" when "at" is a plan. Never invent a time.',
  'calendar: dated events, such as follow-up appointments and home health visits from chart.appointments, with "time" when known and "detail" for who it is with.',
].join('\n');

// The exact shape of every component, from the catalog. The model answers in plain JSON rather than
// schema-constrained output (the union of every component is too large for Anthropic's
// structured-output grammar), so it needs the shapes spelled out; each module is checked afterwards.
// Written TypeScript-style, with the fields every card shares given once and the fields the server
// sets left out: JSON Schema for each component came to about 7k tokens on every call, this to under 2k.
const serverSet = 'Set by the server; leave out.';
type Shape = Record<string, z.ZodTypeAny>;
const components = uiComponentSchema.options as unknown as z.ZodObject<Shape>[];
const itemShape = (component: z.ZodObject<Shape>) => ((component.shape.items as z.ZodArray<z.ZodObject<Shape>>).element).shape;
const shared = (shapes: Shape[]) => new Set(Object.keys(shapes[0]).filter((key) => shapes.every((shape) => key in shape)));
const sharedCard = shared(components.map((component) => component.shape));
const sharedItem = shared(components.map(itemShape));

function typeText(type: z.ZodTypeAny, indent: string): string {
  if (type instanceof z.ZodString) return 'string';
  if (type instanceof z.ZodNumber) return 'number';
  if (type instanceof z.ZodBoolean) return 'boolean';
  if (type instanceof z.ZodLiteral) return JSON.stringify(type.value);
  if (type instanceof z.ZodEnum) return (type.options as string[]).map((option) => JSON.stringify(option)).join(' | ');
  if (type instanceof z.ZodTuple) return `[${(type.items as z.ZodTypeAny[]).map((item) => typeText(item, indent)).join(', ')}]`;
  if (type instanceof z.ZodArray) {
    const { minLength, maxLength } = type._def;
    const bounds = minLength && maxLength ? ` (${minLength.value} to ${maxLength.value})` : minLength ? ` (at least ${minLength.value})` : maxLength ? ` (at most ${maxLength.value})` : '';
    return `${typeText(type.element, indent)}[]${bounds}`;
  }
  if (type instanceof z.ZodObject) return `{\n${fieldLines(type.shape, `${indent}  `)}${indent}}`;
  return 'unknown';
}

// "bare" leaves out the descriptions, for shared fields already described once above
function fieldLines(shape: Shape, indent: string, skip = new Set<string>(), bare = false): string {
  return Object.entries(shape).filter(([key]) => !skip.has(key)).map(([key, type]) => {
    const optional = type instanceof z.ZodOptional;
    const inner: z.ZodTypeAny = optional ? type.unwrap() : type;
    const note = type.description ?? inner.description;
    if (note === serverSet) return '';
    return `${indent}${key}${optional ? '?' : ''}: ${typeText(inner, indent)}${note && !bare ? ` // ${note}` : ''}\n`;
  }).join('');
}

const only = (shape: Shape, keys: Set<string>) => Object.fromEntries(Object.entries(shape).filter(([key]) => keys.has(key)));

let shapes: string | undefined;
function componentShapes() {
  shapes ??= [
    'Every module has these fields, then its component\'s own:',
    '  type: the component\'s name',
    fieldLines(only(components[0].shape, sharedCard), '  ', new Set(['type', 'items'])).trimEnd(),
    'Every item in "items" has, besides its component\'s own fields:',
    fieldLines(only(itemShape(components[0]), sharedItem), '  ').trimEnd(),
    ...components.map((component) => {
      const { items, ...own } = component.shape;
      return [
        `${(component.shape.type as z.ZodLiteral<string>).value}: ${component.description ?? ''}`,
        fieldLines(own, '  ', sharedCard).trimEnd(),
        // The shared item fields are repeated bare: listed only once, the model left "sources" off metric tiles
        `  items: {\n${fieldLines(itemShape(component), '    ', sharedItem)}${fieldLines(only(itemShape(component), sharedItem), '    ', undefined, true)}  }[]${typeText(items, '').match(/ \(.*\)$/)?.[0] ?? ''}`,
      ].filter(Boolean).join('\n');
    }),
  ].join('\n');
  return shapes;
}

// The shape of a good answer, with placeholders so the model can't copy facts from it
const example = JSON.stringify({ modules: [
  { type: 'infoRow', module: 'discharge-plan', about: 'Target date, destination, discharge order and equipment', category: 'discharge', title: 'Discharge plan', items: [{ label: 'Estimated discharge', value: '<date>', sources: ['<patient id>'] }, { label: 'Discharge order', value: '<signed or Not placed>', status: { label: '<a word or two>', tone: 'neutral' }, sources: ['<order id>'] }] },
  { type: 'list', module: 'discharge-barriers', about: 'What could still delay discharge', category: 'discharge', title: 'Blockers', items: [{ text: '<item>: <where it stands, a few words>', details: ['Case management · today 08:30'], tone: 'warning', sources: ['<note id>'] }] },
] });

const rules = [
  'Every item\'s "sources" lists the "id" of each chart record that states it, copied exactly from "chart". Leave out any fact you can\'t cite. Never invent values, names, times, ids or plans.',
  '"module" is a short kebab-case id for the topic, like "discharge-barriers". "about" is the question the module answers, in under 12 words and without today\'s values, so it can be regenerated later: e.g. "Is the discharge order signed, when, and to where".',
  '"category" sets the card\'s color: pick the one that fits the topic (discharge, background, clinical, treatment, education, or updates for what changed recently).',
  'Tone: "good" when it is done or in range, "warning" when it needs attention or is still open, "critical" only for something unsafe or urgent (out-of-range vitals, a new problem, a panic result), otherwise "neutral".',
  'Use the counts in chart.dischargeChecklistSummary as they are; don\'t count records yourself.',
  'Pertinent only: abnormal results and things to act on, not normal ones, unless normal is the answer the nurse is waiting for.',
  'The patient header already shows name, age, allergies, code status and admit date; don\'t spend a module on them unless they matter right now.',
  'Leave out "changed" and "updatedAt": the server fills them.',
  'Write times like "10/31 08:30", or "today 08:30" on the day of chart.now. Keep drug names, doses and numbers exactly as charted.',
].map((rule) => `- ${rule}`).join('\n');

// The same for every patient and tab, so it caches with the chart that follows it. What changes per
// tab (the research brief) comes after the chart, in viewPrompt.
async function viewSystem() {
  return [
    'You generate the AI sidebar a hospital nurse sees beside the EHR chart. It is a stack of modules: each answers one question the nurse has right now, drawn as one of the components below and filled only with facts from "chart". The user message gives the chart, then a brief from co-design sessions with nurses on what they want to see on the tab they have open, then the nurse\'s own pinned and removed modules.',
    '',
    'How to build it:',
    `- ${maxModules - 2} to ${maxModules} modules in total, the most important first. Build what the brief's task for this tab asks for, filled from what this patient's chart actually shows. Skip a module the chart has nothing for; never pad with general facts.`,
    '- Easy to scan: titles of 1 to 3 words. Each line under 12 words, the fact first ("Commode delivery: not confirmed", not "The vendor has not yet confirmed the delivery window for the commode"). At most 5 items per module (6 tiles in a metricGrid). Never say the same fact in two modules.',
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

// Small models write null for a field they leave out; the catalog expects it missing
const withoutNulls = (value: unknown): unknown => (Array.isArray(value) ? value.map(withoutNulls)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== null).map(([key, entry]) => [key, withoutNulls(entry)]))
  : value);

// Slips small models make that don't need the whole module thrown away: an item with no "sources"
// (kept, and flagged as unsourced in the sidebar), a metric with no "abnormal", a time like "9:30 AM"
type Loose = Record<string, unknown>;
function repair(module: unknown): unknown {
  const { type, items } = (module ?? {}) as Loose;
  if (!Array.isArray(items)) return module;
  return { ...(module as Loose), items: items.map((entry) => {
    if (!entry || typeof entry !== 'object') return entry;
    const item: Loose = { sources: [], ...(entry as Loose) };
    if (type === 'metricGrid' && typeof item.abnormal !== 'boolean') item.abnormal = false;
    if (type === 'calendar' && typeof item.time === 'string') {
      const time = item.time.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
      const hour = time && (Number(time[1]) % 12) + (time[3]?.toLowerCase() === 'pm' ? 12 : time[3] ? 0 : Number(time[1]) >= 12 ? 12 : 0);
      if (time) item.time = `${String(hour).padStart(2, '0')}:${time[2]}`;
      else delete item.time;
    }
    return item;
  }) };
}

// The modules that match a catalog component; the rest are logged and dropped
function parseModules(ctx: ModuleContext, raw: unknown[]): UiComponent[] {
  return raw.flatMap((item, index) => {
    const parsed = uiComponentSchema.safeParse(repair(withoutNulls(item)));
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
    const [component] = parsed ? checkModules(ctx, [parsed]) : [];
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
      cachedPrefix: promptJson({ chart: chartForPrompt(ctx.snapshot) }),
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
    // Modules that streamed before the answer broke were each checked; keep them
    ctx.warnings.push(`compose-view failed (${error instanceof Error ? error.message : String(error)}); ${streamed.length ? `keeping the ${streamed.length} module(s) that streamed` : 'showing rule-built modules'}`);
    modules = streamed.length ? streamed : fallbackView(ctx, hidden, kept);
  }
  let checked = checkModules(ctx, modules).filter((component) => !hidden.includes(component.module));

  // A kept module the model skipped is generated on its own, so the nurse's pins never vanish
  const missing = kept.filter((intent) => !checked.some((component) => component.module === intent.id));
  if (missing.length) {
    ctx.warnings.push(`compose-view left out kept module(s) ${missing.map((item) => item.id).join(', ')}; generating them one by one`);
    const filled = await Promise.all(missing.map((intent) => composeModule(model, ctx, intent.about, intent)));
    checked = [...checked, ...filled.filter((component): component is UiComponent => component !== null)];
  }

  // A small model sometimes leaves too few usable modules; rule-built ones fill the gap
  const own = checked.filter((component) => !keptIds.includes(component.module));
  if (own.length < minOwnUsable) {
    const taken = [...hidden, ...checked.map((component) => component.module)];
    const extra = checkModules(ctx, fallbackView(ctx, taken, []).filter((component) => !taken.includes(component.module))).slice(0, minOwnUsable - own.length);
    if (extra.length) ctx.warnings.push(`compose-view gave ${own.length} usable module(s); added rule-built ${extra.map((component) => component.module).join(', ')}`);
    own.push(...extra);
  }

  // Kept modules first in the nurse's order, then the model's own, up to the limit
  return [...keptIds.flatMap((id) => checked.filter((component) => component.module === id)), ...own.slice(0, room)];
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
      cachedPrefix: promptJson({ chart: chartForPrompt(ctx.snapshot) }),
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

// What the server checks in every generated module: ids are clean and unique. It also gives each
// metric tile the chart's own earlier readings for what it cites, so its expanded chart can't be made
// up. Citations are checked later for every module (resolveSources in sources.ts) and flagged when
// they don't match a record.
const trendPoints = 12;
function checkModules(ctx: ModuleContext, modules: UiComponent[]): UiComponent[] {
  const observations = new Map(
    [...ctx.snapshot.detail.vitalHistory, ...ctx.snapshot.detail.labHistory].flatMap((series) => series.points.map((point) => [point.id, { series, at: point.at }] as const)),
  );
  const seen = new Set<string>();
  return modules.map((component) => {
    let id = slug(component.module);
    for (let n = 2; seen.has(id); n++) id = `${slug(component.module)}-${n}`;
    seen.add(id);
    if (component.type !== 'metricGrid') return { ...component, module: id };
    const items = component.items.map((item) => {
      const cited = item.sources.map((ref) => observations.get(ref)).find(Boolean);
      // A unit that doesn't match means the tile cited some other reading
      if (!cited || (item.unit && cited.series.unit !== item.unit)) return item;
      // When it was measured comes from the reading, so the model doesn't spend time writing it out
      const { series, at } = cited;
      if (series.points.length < 2) return { ...item, at };
      return { ...item, at, trend: { low: series.low, high: series.high, points: series.points.slice(-trendPoints).map((point) => ({ at: point.at, value: point.value })) } };
    });
    return { ...component, module: id, items };
  });
}
