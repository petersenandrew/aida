import { zodSchema } from 'ai';
import { z } from 'zod';
import type { ModuleIntent } from '@app/contracts/sidebar';
import { uiComponentSchema, type UiComponent } from '@app/sidebar-catalog';
import type { ModelClient } from './model';
import { fallbackView, type ModuleContext } from './modules';
import { researchBrief } from './research';
import { chartForPrompt } from './snapshot';

// The model generates the sidebar: it decides what each module is about and fills it from the chart,
// briefed with what nurses told us they need at this point in their workflow (research.ts). The
// catalog's components are the only fixed part. The server then checks what came back (checkModules)
// and falls back to rule-built modules (modules.ts) when there is no model or the call fails.
//
// For speed a view is several calls rather than one long answer: a short plan of the modules, then
// one call per module, each started as soon as its line of the plan is written, so they run side
// by side. Every call sends the same system prompt and chart first, so providers that cache
// (Anthropic) pay for the chart once per patient.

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

// The same for every call, patient and tab, so it caches with the chart that follows it. What changes
// per call (the tab's brief and what to write) comes after the chart, in the prompt.
async function system() {
  return [
    'You write the AI sidebar a hospital nurse sees beside the EHR chart. It is a stack of modules: each answers one question the nurse has right now, drawn as one of the components below and filled only with facts from "chart". The user message gives the chart, then a brief from co-design sessions with nurses on what they want to see on the tab they have open, then what to write.',
    '',
    'How to write a module:',
    '- Build what the brief\'s task for this tab asks for, filled from what this patient\'s chart actually shows. Never pad with general facts.',
    '- Easy to scan: titles of 1 to 3 words. Each line under 12 words, the fact first ("Commode delivery: not confirmed", not "The vendor has not yet confirmed the delivery window for the commode"). At most 5 items per module (6 tiles in a metricGrid).',
    '- Cite the one or two records that state each fact most directly, not every related record.',
    rules,
    '',
    'Components, when to use each:',
    componentGuide,
    '',
    'Their exact JSON shapes:',
    await componentShapes(),
    '',
    `Example modules (placeholders, not facts): ${example}`,
  ].join('\n');
}

const chartPrefix = (ctx: ModuleContext) => JSON.stringify({ chart: chartForPrompt(ctx.snapshot) });
const brief = (ctx: ModuleContext) => ['Brief for this tab:', researchBrief(ctx.context, ctx.stage.stage), '', JSON.stringify({ stage: { stage: ctx.stage.stage, rationale: ctx.stage.rationale } })].join('\n');

// One line of the plan: what a module is about and how it's drawn, before it's written
const plannedSchema = z.object({ type: z.string(), module: z.string(), category: z.string(), title: z.string(), about: z.string() });
// What a module call is told to write: the plan's line, or a kept module's intent (no type yet)
type ModuleSpec = ModuleIntent & { type?: string; category?: string };
type Peer = { title: string; about: string };

// Promises the view awaits later; this keeps one that fails first (say, when the nurse leaves the
// tab) from counting as unhandled in the meantime
const settleLater = <T>(promise: Promise<T>) => {
  promise.catch(() => {});
  return promise;
};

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

// onModule gets each module as soon as it is written and passes the checks, so the sidebar can show
// it before the rest are done. The returned list is final: kept modules in the nurse's order, then
// the model's own in the plan's order.
export async function composeView(model: ModelClient, ctx: ModuleContext, hidden: string[], kept: ModuleIntent[], onModule?: (component: UiComponent) => void): Promise<UiComponent[]> {
  const keptIds = kept.map((item) => item.id);
  const room = Math.max(minOwn, maxModules - kept.length);
  const planned: ModuleSpec[] = [];
  const own: Promise<UiComponent | null>[] = [];
  const show = (component: UiComponent | null) => {
    if (component) onModule?.(component);
    return component;
  };
  // What the rest of the view covers, so a module doesn't repeat another's facts
  const peers = (): Peer[] => [...kept, ...planned].map(({ title, about }) => ({ title, about }));
  const write = (spec: ModuleSpec) => settleLater(writeModule(model, ctx, `module:${spec.id}`, specAsk(spec, peers().filter((peer) => peer.title !== spec.title)), spec).then(show));

  // Kept modules are written once the plan has started answering: by then the provider has cached
  // the chart, so they don't each pay for it
  let begin!: () => void;
  const begun = new Promise<void>((resolve) => {
    begin = resolve;
  });
  const keptModules = kept.map((intent) => settleLater(begun.then(() => write(intent))));

  try {
    await model.generateObject({
      task: 'plan-view',
      system: await system(),
      cachedPrefix: chartPrefix(ctx),
      prompt: [
        brief(ctx),
        '',
        JSON.stringify({ nurse: { kept, removed: hidden } }),
        '',
        `Plan the modules to add: ${Math.max(minOwn, room - 2)} to ${room}, the most important first. Plan what the brief's task asks for that this patient's chart actually has; skip a module the chart has nothing for. Never plan two modules about the same thing.`,
        '"nurse.kept" are modules the nurse pinned or locked; they are written separately, so plan neither them nor anything about the same thing. Plan nothing with an id in "nurse.removed" or about the same thing.',
        'Each line of the plan: "type" (a component above), "module", "category", "title" and "about", as the rules above describe them.',
        'Answer with only a JSON object {"plan": [{"type": ..., "module": ..., "category": ..., "title": ..., "about": ...}, ...]}. No text before or after it.',
      ].join('\n'),
      schema: z.object({ plan: z.array(z.unknown()) }),
      format: 'json-text',
      // No thinking: the brief says what to build, so thinking adds time, not quality
      effort: 'none',
      // Each module is written as soon as its line of the plan is
      onItem: (item) => {
        begin();
        const parsed = plannedSchema.safeParse(withoutNulls(item));
        if (!parsed.success) {
          ctx.warnings.push(`dropped a line of the plan: ${parsed.error.issues.slice(0, 2).map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ')}`);
          return;
        }
        const { module, ...line } = parsed.data;
        const id = slug(module);
        if (planned.length >= room || hidden.includes(id) || keptIds.includes(id) || planned.some((spec) => spec.id === id)) return;
        const spec: ModuleSpec = { id, ...line };
        planned.push(spec);
        own.push(write(spec));
      },
      // Without a model there is no plan; the rules build the view below
      fallback: () => ({ plan: [] }),
    });
  } catch (error) {
    if (isAbort(error)) throw error;
    // Lines that streamed before the answer broke are already being written; keep them
    ctx.warnings.push(`plan-view failed (${error instanceof Error ? error.message : String(error)}); ${planned.length ? `writing the ${planned.length} module(s) planned before it broke` : 'showing rule-built modules'}`);
  } finally {
    begin();
  }

  const done = (list: (UiComponent | null)[]) => list.filter((component): component is UiComponent => component !== null);
  const keptDone = done(await Promise.all(keptModules));
  const mine = done(await Promise.all(own));

  // With no plan the rules build the model's part of the view; a small model sometimes leaves too
  // few usable modules, and rule-built ones fill the gap
  const want = planned.length ? minOwnUsable : room;
  if (mine.length < want) {
    const taken = [...hidden, ...keptIds, ...mine.map((component) => component.module)];
    const extra = checkModules(ctx, fallbackView(ctx, taken, []).filter((component) => !taken.includes(component.module))).slice(0, want - mine.length);
    if (extra.length && planned.length) ctx.warnings.push(`compose-view gave ${mine.length} usable module(s); added rule-built ${extra.map((component) => component.module).join(', ')}`);
    mine.push(...extra);
  }

  return [...keptIds.flatMap((id) => keptDone.filter((component) => component.module === id)), ...mine.slice(0, room)];
}

// What a module call is asked to write: a line of the plan (type and category set), or a kept
// module (the model picks them). The server sets "module", "title" and "about", so the model doesn't
// spend time writing them out again.
function specAsk(spec: ModuleSpec, peers: Peer[]) {
  return [
    `Write this module: ${JSON.stringify({ title: spec.title, about: spec.about, ...(spec.type ? { type: spec.type, category: spec.category } : {}) })}`,
    spec.type ? 'Use its type and category.' : 'It is one the nurse pinned: answer its "about" from the current chart, with the component that fits best.',
    peers.length ? `The other modules in this view, whose facts it shouldn't repeat: ${JSON.stringify(peers)}` : '',
    'Answer with only the module\'s JSON object, e.g. {"type": ..., "category": ..., "items": [...]}: its "type", "category" and the rest of its shape above, without "module", "title" and "about", which are set. No text before or after it.',
  ].filter(Boolean).join('\n');
}

// One module the nurse asked for in their own words
export function composeModule(model: ModelClient, ctx: ModuleContext, request: string): Promise<UiComponent | null> {
  return writeModule(model, ctx, 'module:ask', [
    `The nurse asked: ${JSON.stringify(request)}. Write one module that answers it. If the chart has nothing for the request, say so in a textBlock.`,
    'Answer with only the module\'s JSON object, matching one of the shapes above. No text before or after it.',
  ].join('\n'));
}

// One call for one module. "fixed" is the id, title and about it must have, from the plan or a kept module.
async function writeModule(model: ModelClient, ctx: ModuleContext, task: string, ask: string, fixed?: ModuleIntent): Promise<UiComponent | null> {
  try {
    const { object } = await model.generateObject({
      task,
      system: await system(),
      cachedPrefix: chartPrefix(ctx),
      prompt: [brief(ctx), '', ask].join('\n'),
      // Checked against the catalog below, where a mismatch is logged
      schema: z.record(z.string(), z.unknown()),
      format: 'json-text',
      // One module from a plan's line is copying facts from the chart, not reasoning
      effort: 'none',
      // Without a model there is nothing to write a free-form module with; the rules' own modules
      // stand in for kept ones that share their id
      fallback: (): Record<string, unknown> => (fixed && fallbackView(ctx, [], [fixed]).find((component) => component.module === fixed.id)) || {},
    });
    if (!object.type) {
      if (Object.keys(object).length) ctx.warnings.push(`${fixed ? fixed.id : 'requested module'}: the answer had no "type"`);
      return null;
    }
    const [parsed] = parseModules(ctx, [fixed ? { ...object, module: fixed.id, title: fixed.title, about: fixed.about } : object]);
    if (!parsed) return null;
    const [component] = checkModules(ctx, [parsed]);
    return component ?? null;
  } catch (error) {
    if (isAbort(error)) throw error;
    ctx.warnings.push(`${fixed ? fixed.id : 'requested module'} failed (${error instanceof Error ? error.message : String(error)})`);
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
