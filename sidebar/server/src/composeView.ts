import { z } from 'zod';
import type { LockedCard } from '@app/contracts/sidebar';
import { uiComponentSchema, type UiComponent } from '@app/sidebar-catalog';
import type { ModelClient } from './model';
import { dischargeChecklistId, fallbackView, ruleCard, targetCards, topicCard, type ModuleContext } from './modules';
import { researchBrief } from './research';
import { chartForPrompt, promptJson } from './snapshot';

// The model writes the sidebar's cards: it groups the chart's facts into the design team's approved
// templates, following their Rules (docs/sidebar-rules.md) and the co-design information needs for
// the context (research.ts). The server then checks what came back (checkModules, and the citations
// in routes.ts) and falls back to rule-built cards (modules.ts) when there is no model or the call fails.

// However many the nurse locks, the model still adds a couple of its own
const minOwn = 2;
// Fewer of the model's own cards than this, and rule-built ones are added
const minOwnUsable = 4;

const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';

// When to use each component, so the model picks a shape that fits the answer. These follow the
// design team's component rules.
const componentGuide = [
  'Choose the template for the information need, not just the shape of the data:',
  'info (Info Row): a meaningful label and a concise factual value, attribute or standalone status, for comparable attributes such as the discharge plan, pertinent results or orders. At most two data fields per row: the value, and optionally "status", a source-backed status such as "Delivered" or "Pending", never an explanation. No filler values.',
  'list (List): several related informational points. Each finding, medication, instruction or point is the item\'s "title" itself, a complete concise phrase keeping clinically material qualifiers; never a source column name followed by a paragraph. At most one "detail" line and one "date".',
  'metric (Metric Grid): current numeric measurements, each tile citing the one reading it shows (blood pressure cites its systolic and diastolic readings). The server fills the measurement time and trend from the reading. A missing measurement is not zero; leave it out.',
  'checklist (Checklist): only tasks from chart.dischargeChecklist, one task per item, copying its label and done state, citing exactly its own task id.',
  'tracker (Tracker): meaningfully ordered steps, events or documented changes, each "completed", "in-progress" or "pending" from what is documented, never inferred from the date or stage. "date" only when charted.',
  'calendar (Calendar): dated events such as booked follow-up appointments, with the date as charted.',
  'A card may hold only one template. Combine related facts into one card; never say the same fact in two cards.',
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
  { type: 'info', module: 'discharge-plan', about: 'Target date, destination, discharge order and equipment', category: 'discharge', title: 'Discharge plan', items: [{ label: 'Estimated discharge', value: '<date>', sources: ['<patient id>'] }, { label: 'Equipment', value: '<item>', status: '<Delivered or Pending>', sources: ['<order id>'] }] },
  { type: 'list', module: 'discharge-barriers', about: 'What could still delay discharge', category: 'discharge', title: 'Blockers', items: [{ title: '<item>: <where it stands, a few words>', detail: 'Case management', date: '<the note\'s createdAt>', sources: ['<note id>'] }] },
] });

const rules = [
  'Every item\'s "sources" lists the "id" of each chart record that states it, copied exactly from "chart", e.g. "sources": ["anne-tsk-006"]. An item without "sources" is thrown away: no source, no patient fact. Never present inference, estimates or general medical knowledge as recorded data. Never invent values, names, dates, ids or plans.',
  '"module" is a short kebab-case id for the topic, like "discharge-barriers". "about" is the question the card answers, in under 12 words and without today\'s values, so it can be regenerated later: e.g. "Is the discharge order signed, when, and to where".',
  '"category" comes from the card\'s whole content and purpose, never its template or urgency: background, clinical, care, education, discharge, or updates for documented changes.',
  'The EHR already shows, outside the sidebar: patient name, sex, age, DOB, MRN, language, unit and bed, code status, isolation, allergies, admission date and hospital day, reason for admission, attending, expected discharge, care team and active problems. Don\'t spend a card only repeating these unchanged. Include them where a card needs them as context, a task depends on them, or they changed.',
  'Pertinent only: abnormal results and things to act on, not normal ones, unless normal is the answer the nurse is waiting for. Important safety information (critical or out-of-range values, a documented medication-allergy conflict, a changed code or isolation status) is never left out because another tab is open.',
  'Use the counts in chart.dischargeChecklistSummary as they are; don\'t count records yourself.',
  'Dates and times only in "date" fields, copied from the record. Keep drug names, doses and numbers exactly as charted.',
  'Support the nurse: never recommend treatment, suggest doses, judge whether discharge is safe, or place, sign or cancel orders.',
].map((rule) => `- ${rule}`).join('\n');

// The same for every patient and tab, so it caches with the chart that follows it. What changes per
// tab (the research brief) comes after the chart, in viewPrompt.
async function viewSystem() {
  return [
    'You write the cards of the AI sidebar a hospital nurse sees beside the EHR chart. Each card answers one information need the nurse has right now, drawn as one of the approved templates below and filled only with facts from "chart". The user message gives the chart, then a brief with the information context, its co-design information needs, the tab the nurse has open and the care stage, then the nurse\'s locked and removed cards.',
    '',
    'How to build it:',
    `- Aim for ${targetCards} cards, the most important first: cover the brief's information needs that this patient's chart actually has, grouping related facts into cards. Never invent content or empty cards to reach ${targetCards}; skip a need the chart has nothing for.`,
    '- Easy to scan: titles of 1 to 3 words. Each line under 12 words, the fact first ("Commode delivery: not confirmed", not "The vendor has not yet confirmed the delivery window for the commode"). At most 6 items per card (8 tiles in a metric card).',
    '- Cite the record that states each fact most directly first; usually one id per fact.',
    '- "nurse.locked" are cards the nurse locked. Write each of them first, with the same "module" id and "title", answering its "about" from the current chart. They count toward the total.',
    '- Write nothing with an id in "nurse.removed" or about the same thing.',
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

// Slips small models make that don't need the whole card thrown away: an item with no "sources"
// (then dropped on its own when citations are checked), a calendar date with a time on it, a tracker
// state in other words ("done", "active"), more metric tiles than the grid holds
type Loose = Record<string, unknown>;
const trackerStates: Record<string, string> = { done: 'completed', complete: 'completed', current: 'in-progress', active: 'in-progress', started: 'in-progress', 'not-started': 'pending', open: 'pending' };
function repair(module: unknown): unknown {
  const { type, items } = (module ?? {}) as Loose;
  if (!Array.isArray(items)) return module;
  return { ...(module as Loose), items: items.slice(0, type === 'metric' ? 8 : undefined).map((entry) => {
    if (!entry || typeof entry !== 'object') return entry;
    const item: Loose = { sources: [], ...(entry as Loose) };
    if (type === 'calendar' && typeof item.date === 'string') item.date = item.date.slice(0, 10);
    if (type === 'tracker' && typeof item.status === 'string') {
      const status = item.status.toLowerCase().replace(/\s+/g, '-');
      item.status = trackerStates[status] ?? status;
    }
    // A number written where the template takes text, like a metric value of 84 for "84"
    for (const [key, value] of Object.entries(item)) if (typeof value === 'number') item[key] = String(value);
    return item;
  }) };
}

// An Info Row card written with List items (a "title", or a "label" with no "value") is a List, the
// label becoming the item's line. Not when the items are tasks ("done"): those belong in the checklist.
function retype(module: unknown): unknown {
  const { type, items } = (module ?? {}) as Loose;
  if (type !== 'info' || !Array.isArray(items) || !items.length) return module;
  const listItems = items.every((item) => item && typeof item === 'object' && ('title' in item || 'label' in item) && !('value' in item) && !('done' in item));
  if (!listItems) return module;
  return { ...(module as Loose), type: 'list', items: items.map(({ label, ...item }: Loose) => ({ title: label, ...item })) };
}

const describeIssues = (issues: z.ZodIssue[]) => issues.slice(0, 2).map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ');

// The modules that match a catalog component; the rest are logged and dropped. When only some of a
// module's items are malformed, those items are dropped and the rest of the card kept.
function parseModules(ctx: ModuleContext, raw: unknown[]): UiComponent[] {
  return raw.flatMap((item, index) => {
    const module = retype(repair(withoutNulls(item)));
    const name = String((item as { module?: unknown })?.module ?? `#${index + 1}`);
    const parsed = uiComponentSchema.safeParse(module);
    if (parsed.success) return [parsed.data];
    const badItems = new Set(parsed.error.issues.map((issue) => (issue.path[0] === 'items' && typeof issue.path[1] === 'number' ? issue.path[1] : -1)));
    const items = (module as Loose).items;
    if (!badItems.has(-1) && Array.isArray(items)) {
      const kept = uiComponentSchema.safeParse({ ...(module as Loose), items: items.filter((_entry, at) => !badItems.has(at)) });
      if (kept.success) {
        ctx.warnings.push(`${name}: dropped ${badItems.size} of ${items.length} malformed item(s): ${describeIssues(parsed.error.issues)}`);
        return [kept.data];
      }
    }
    ctx.warnings.push(`dropped module ${name}: ${describeIssues(parsed.error.issues)}`);
    return [];
  });
}

// The view's names in the recorded answers (model.ts), most specific first: patient, context, the
// tab with and without its subtab, and care stage. A recording under the tab alone covers every subtab.
export function viewReplayKeys(ctx: ModuleContext) {
  const { activity, subtab } = ctx.tab;
  const key = (place: string) => [ctx.snapshot.patient.id, ctx.workflow, place, ctx.stage.stage].join('|');
  return subtab ? [key(`${activity} › ${subtab}`), key(activity)] : [key(activity)];
}

// onModule gets each module as soon as the model has written it and it passes the checks, so the
// sidebar can show it before the rest are done. The returned list, checked again as a whole, is final.
export async function composeView(model: ModelClient, ctx: ModuleContext, removed: string[], locked: LockedCard[], onModule?: (component: UiComponent) => void): Promise<UiComponent[]> {
  const lockedIds = locked.map((item) => item.id);
  const room = Math.max(minOwn, targetCards - locked.length);
  const streamed: UiComponent[] = [];
  // The whole answer is checked again at the end, which logs its warnings; these would repeat them
  const quiet: ModuleContext = { ...ctx, warnings: [] };
  const onItem = onModule && ((item: unknown) => {
    const [parsed] = parseModules(quiet, [item]);
    const [component] = parsed ? checkModules(ctx, [parsed]) : [];
    if (!component || removed.includes(component.module) || streamed.some((shown) => shown.module === component.module)) return;
    if (!lockedIds.includes(component.module) && streamed.filter((shown) => !lockedIds.includes(shown.module)).length >= room) return;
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
        researchBrief(ctx.workflow, ctx.tab, ctx.stage.stage),
        '',
        JSON.stringify({ stage: { stage: ctx.stage.stage, rationale: ctx.stage.rationale }, nurse: { locked, removed } }),
      ].join('\n'),
      schema: viewSchema,
      format: 'json-text',
      // Low effort: the brief says what to build, so deep thinking adds time, not quality
      effort: 'low',
      onItem,
      replayKeys: viewReplayKeys(ctx),
      fallback: () => ({ modules: fallbackView(ctx, removed, locked) }),
    });
    modules = parseModules(ctx, object.modules);
    if (modules.length === 0) throw new Error('no module matched a catalog component');
  } catch (error) {
    if (isAbort(error)) throw error;
    // Modules that streamed before the answer broke were each checked; keep them
    ctx.warnings.push(`compose-view failed (${error instanceof Error ? error.message : String(error)}); ${streamed.length ? `keeping the ${streamed.length} module(s) that streamed` : 'showing rule-built modules'}`);
    modules = streamed.length ? streamed : fallbackView(ctx, removed, locked);
  }
  // The discharge checklist id belongs to the EHR's checklist: a model card under it that isn't a
  // checklist is renamed, so it never collides with the real one. In Discharge Navigation the
  // server supplies that checklist itself, so the model's own checklists are left out.
  const serverChecklist = ctx.workflow === 'discharge' && !removed.includes(dischargeChecklistId) ? checkModules(ctx, [ruleCard(ctx, dischargeChecklistId)].filter((component): component is UiComponent => component !== null)) : [];
  let checked = checkModules(ctx, modules
    .filter((component) => !(ctx.workflow === 'discharge' && (component.type === 'checklist' || component.module === dischargeChecklistId)))
    .map((component) => component.module === dischargeChecklistId && component.type !== 'checklist' ? { ...component, module: `${dischargeChecklistId}-summary` } : component))
    .filter((component) => !removed.includes(component.module));
  // A locked discharge checklist is the server's, not one for the model to write again
  if (lockedIds.includes(dischargeChecklistId)) checked = [...serverChecklist, ...checked];

  // A locked module the model skipped is generated on its own, so the nurse's locks never vanish
  const missing = locked.filter((intent) => !checked.some((component) => component.module === intent.id));
  if (missing.length) {
    ctx.warnings.push(`compose-view left out locked module(s) ${missing.map((item) => item.id).join(', ')}; generating them one by one`);
    const filled = await firstThenRest(missing, (intent) => composeModule(model, ctx, intent.about, intent));
    checked = [...checked, ...filled.filter((component): component is UiComponent => component !== null)];
  }

  // Discharge Navigation always shows the EHR's discharge checklist, copied from the chart by the
  // server rather than written by the model: it is the EHR's own task list, kept in sync when ticked
  const own = checked.filter((component) => !lockedIds.includes(component.module));
  // Counted before the server's checklist, which isn't the model's work
  const written = own.length;
  // Screenshot build: Barriers first, the checklist after it, then the rest
  const barriers = own.findIndex((component) => component.module === 'discharge-barriers');
  if (barriers > 0) own.unshift(...own.splice(barriers, 1));
  if (!checked.some((component) => component.module === dischargeChecklistId)) own.splice(barriers >= 0 ? 1 : 0, 0, ...serverChecklist);

  // A small model sometimes leaves too few usable modules; rule-built ones fill the gap
  if (written < minOwnUsable) {
    const taken = [...removed, ...checked.map((component) => component.module), ...own.map((component) => component.module)];
    const extra = checkModules(ctx, fallbackView(ctx, taken, []).filter((component) => !taken.includes(component.module))).slice(0, minOwnUsable - written);
    if (extra.length) ctx.warnings.push(`compose-view gave ${written} usable module(s); added rule-built ${extra.map((component) => component.module).join(', ')}`);
    own.push(...extra);
  }

  // Locked cards first in the nurse's order, then the model's own, up to the limit, each card once
  const ordered = [...lockedIds.flatMap((id) => checked.filter((component) => component.module === id)), ...own.slice(0, room)];
  return ordered.filter((component, index) => ordered.findIndex((other) => other.module === component.module) === index);
}

// Runs the first call alone so it writes the chart to the provider's prompt cache, then the rest
// together, reading it: calls started at the same moment each pay for the whole chart
export async function firstThenRest<T, R>(items: T[], run: (item: T) => Promise<R>): Promise<R[]> {
  if (items.length < 2) return Promise.all(items.map(run));
  const first = await run(items[0]);
  return [first, ...(await Promise.all(items.slice(1).map(run)))];
}

// One card for an Add Card topic, or a locked card the view left out. "existing" are the cards already
// shown, so a topic they cover isn't repeated.
export async function composeModule(model: ModelClient, ctx: ModuleContext, request: string, intent?: LockedCard, existing: LockedCard[] = []): Promise<UiComponent | null> {
  try {
    const { object } = await model.generateObject({
      task: intent ? `module:${intent.id}` : `topic:${request}`,
      // The same for every topic, tab and locked card, so it caches with the chart that follows it.
      // What changes per call (the brief, the locked card's id) comes after the chart, in the prompt.
      system: [
        'You write one card of the AI sidebar a hospital nurse sees beside the EHR chart, answering "request" (an information need) with one of the approved templates below, filled only with facts from "chart". The nurse picking a topic is not evidence that the patient has that condition or result. The user message gives the chart, then a brief with the information context, the tab the nurse has open and the care stage, then the request.',
        '',
        'How to build it:',
        '- If "use" is given, use its "module" id and "title" exactly.',
        '- Otherwise, if the chart has nothing for the request, or the cards in "shown" already cover it, answer {"module": null}. Never write an empty card.',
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
      prompt: [
        'Brief for this tab:',
        researchBrief(ctx.workflow, ctx.tab, ctx.stage.stage),
        '',
        JSON.stringify({ request, use: intent && { module: intent.id, title: intent.title }, stage: { stage: ctx.stage.stage, rationale: ctx.stage.rationale }, shown: existing.map(({ title, about }) => ({ title, about })) }),
      ].join('\n'),
      schema: z.object({ module: z.unknown() }),
      format: 'json-text',
      effort: 'low',
      // Without a model the rules' own cards stand in: for a locked card that shares their id, or
      // the best rule-built card on the topic that isn't shown yet
      fallback: () => ({ module: (intent ? fallbackView(ctx, [], [intent]).find((component) => component.module === intent.id) : topicCard(ctx, request, existing.map((card) => card.id))) || null }),
    });
    if (!object.module) return null;
    const [parsed] = parseModules(ctx, [object.module]);
    if (!parsed) return null;
    const [component] = checkModules(ctx, [intent ? { ...parsed, module: intent.id, title: intent.title } : parsed]);
    return component ?? null;
  } catch (error) {
    if (isAbort(error)) throw error;
    ctx.warnings.push(`${intent ? intent.id : `topic "${request}"`} failed (${error instanceof Error ? error.message : String(error)})`);
    return null;
  }
}

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'module';

// What the server checks in every generated card: ids are clean and unique, and every fact cites a
// chart record. A citation to no record is removed, a fact left with none is dropped, and a card left
// with no facts is omitted, here rather than later, so cards that won't survive don't count as usable
// and rule-built ones take their place. Metric tiles take their values and trends from the readings
// they cite (payload.ts).
function checkModules(ctx: ModuleContext, modules: UiComponent[]): UiComponent[] {
  const seen = new Set<string>();
  return modules.flatMap((component) => {
    const unknown = new Set<string>();
    const items = component.items
      .map((item) => ({ ...item, sources: item.sources.filter((ref) => ctx.known.has(ref) || !unknown.add(ref)) }))
      .filter((item) => item.sources.length);
    const dropped = component.items.length - items.length;
    if (dropped) ctx.warnings.push(`${component.module}: dropped ${dropped} of ${component.items.length} fact(s) without a valid source${unknown.size ? ` (ids not in the chart: ${[...unknown].join(', ')})` : ''}`);
    if (!items.length) return [];
    let id = slug(component.module);
    for (let n = 2; seen.has(id); n++) id = `${slug(component.module)}-${n}`;
    seen.add(id);
    return [{ ...component, module: id, items } as UiComponent];
  });
}
