import { z } from 'zod';
import type { DischargeStage } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import type { ModelClient } from './model';
import { isPrimary, listedFor, renderModule, sidebarModules, type ModuleContext, type SidebarModule } from './modules';

// What the nurse most needs at each stage, so the view shifts as the patient moves toward discharge.
const stageFocus: Record<DischargeStage, string> = {
  admission: 'Admission safety and workup: allergies, code status and isolation, out-of-range vitals and labs, first doses and IV antibiotics due, results still pending, admission paperwork still open.',
  treatment: 'Response to treatment: vital and lab trends, pain and PRN use, new findings in assessments and notes (delirium, wound, bowels), doses due, results that came back.',
  planning: 'Discharge preparation alongside ongoing care: open checklist items, services and equipment still unconfirmed, teaching still to finish, medication changes, the target date.',
  discharge: 'Getting the patient out the door today: checklist items still open, teach-back and return demonstrations, prescriptions, follow-up and home services not yet confirmed, lines to remove, last doses.',
};

// The same priorities as module ids, for the rule-based view: on Summary they set the order of
// everything, elsewhere they rank the page's modules and pick up to two from other pages.
export const stageModules: Record<DischargeStage, string[]> = {
  admission: ['safety-alerts', 'allergies-code', 'latest-vitals', 'pending-results', 'meds-due', 'worklist', 'abnormal-labs', 'lines-drains', 'problems'],
  treatment: ['vital-trends', 'lab-trends', 'abnormal-labs', 'meds-due', 'prn-medications', 'note-highlights', 'assessments', 'pending-results', 'open-orders', 'intake-output'],
  planning: ['discharge-checklist', 'follow-ups', 'education', 'discharge-readiness', 'note-highlights', 'pending-results', 'meds-due', 'home-medications'],
  discharge: ['discharge-checklist', 'follow-ups', 'education', 'lines-drains', 'meds-due', 'discharge-readiness', 'held-orders'],
};

const maxModules = 6;
// Modules from other pages the view may add, so it stays about the open page
const maxSupplements = 2;

const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';

// Picks the modules for the page the nurse has open, mostly ones about that page, then has the model
// write the ones that need judgment, one call each. Everything else is built by rules (see modules.ts).
// Picking and writing are separate calls because small local models skip optional fields: asked
// for both at once, they list ids and write nothing.
export async function composeView(model: ModelClient, ctx: ModuleContext, hidden: string[]): Promise<UiComponent[]> {
  const summaries = new Map(sidebarModules.map((module) => [module.id, module.summary(ctx)]));
  const candidates = sidebarModules.filter((module) => !hidden.includes(module.id) && summaries.get(module.id));
  if (candidates.length === 0) return [];
  const primary = (module: SidebarModule) => isPrimary(module, ctx.context);
  const schema = z.object({ modules: z.array(z.enum(candidates.map((module) => module.id) as [string, ...string[]])).describe('Ids of the modules to show, most important first.') });
  let ids: string[];
  try {
    ({ object: { modules: ids } } = await model.generateObject({
      task: 'compose-view',
      system: [
        'You arrange a nurse-facing sidebar for an inpatient EHR. It is made of modules: pick 3 to 6 from "modules", most important first.',
        `The sidebar is about the page the nurse has open, so most picks must be modules with "primary": true. Add at most ${maxSupplements} others, only when the discharge-stage focus makes them urgent.`,
        'Use "now" to judge what each module would show. Answer with JSON matching the schema.',
      ].join(' '),
      prompt: JSON.stringify({
        page: ctx.context,
        stage: { stage: ctx.stage.stage, rationale: ctx.stage.rationale },
        focus: stageFocus[ctx.stage.stage],
        modules: candidates.map((module) => ({ id: module.id, title: module.title, about: module.description, primary: primary(module), now: summaries.get(module.id) })),
      }),
      schema,
      fallback: () => ({ modules: fallbackPicks(ctx, candidates) }),
    }));
  } catch (error) {
    if (isAbort(error)) throw error;
    ctx.warnings.push(`compose-view failed (${error instanceof Error ? error.message : String(error)}); showing rule-based modules`);
    ids = fallbackPicks(ctx, candidates);
  }

  const picked = [...new Set(ids)].flatMap((id) => candidates.filter((module) => module.id === id));
  let supplements = 0;
  const picks = picked.filter((module) => primary(module) || ++supplements <= maxSupplements);
  // However the model chose, the open page leads: top up with its own modules
  const wanted = Math.min(3, candidates.filter(primary).length);
  for (const module of fallbackOrder(ctx, candidates)) {
    if (picks.filter(primary).length >= wanted) break;
    if (primary(module) && !picks.includes(module)) picks.push(module);
  }
  // The page's own modules first, in the model's order; supplements after them
  const ordered = [...picks.filter(primary), ...picks.filter((module) => !primary(module))];
  const components = await Promise.all(ordered.slice(0, maxModules).map((module) => composeModule(model, ctx, module)));
  return components.filter((component): component is UiComponent => component !== null);
}

// Writes one module on its own, for "Add module" and for refreshing a pinned or locked one.
export async function composeModule(model: ModelClient, ctx: ModuleContext, module: SidebarModule): Promise<UiComponent | null> {
  if (!module.ai) return renderModule(module, ctx);
  try {
    const { object } = await model.generateObject({
      task: `module:${module.id}`,
      system: [
        'You write one module of a nurse-facing sidebar for an inpatient EHR, as "write" says, using only "input".',
        'Every "sources" list holds the "id" values of the records that directly state the fact. Answer with JSON matching the schema.',
      ].join(' '),
      prompt: JSON.stringify({ page: ctx.context, stage: { stage: ctx.stage.stage, rationale: ctx.stage.rationale }, write: module.ai.instructions, input: module.ai.input(ctx) }),
      // Required, so the model has to write it. The offline stub answers with the fallback unchecked,
      // and null there means "use the rule-built version".
      schema: module.ai.output,
      fallback: () => null,
    });
    return renderModule(module, ctx, object);
  } catch (error) {
    if (isAbort(error)) throw error;
    ctx.warnings.push(`${module.id} failed (${error instanceof Error ? error.message : String(error)}); showing the rule-based version`);
    return renderModule(module, ctx);
  }
}

// Modules in the order the stage puts them, then the ones listing the open page explicitly (on
// Summary, the ones meant for Summary), then library order
function fallbackOrder(ctx: ModuleContext, candidates: SidebarModule[]) {
  const priority = stageModules[ctx.stage.stage];
  const rank = (module: SidebarModule) => (priority.includes(module.id) ? priority.indexOf(module.id) : priority.length);
  const explicit = (module: SidebarModule) => listedFor(module, ctx.context);
  return [...candidates].sort((a, b) => rank(a) - rank(b) || Number(explicit(b)) - Number(explicit(a)));
}

// Without the model: the page brief, the page's own modules in stage order, up to two modules the
// stage puts first from other pages, and safety alerts when something is severe
function fallbackPicks(ctx: ModuleContext, candidates: SidebarModule[]) {
  const ids = candidates.some((module) => module.id === 'page-brief') ? ['page-brief'] : [];
  for (const module of fallbackOrder(ctx, candidates)) {
    if (ids.length >= 5) break;
    if (module.id !== 'page-brief' && isPrimary(module, ctx.context) && (ctx.context.activity !== 'Summary' || module.pages !== 'all')) ids.push(module.id);
  }
  const supplements = stageModules[ctx.stage.stage].slice(0, 3).flatMap((id) => candidates.filter((module) => module.id === id && !ids.includes(id) && !isPrimary(module, ctx.context)));
  ids.push(...supplements.slice(0, maxSupplements).map((module) => module.id));
  const safety = candidates.find((module) => module.id === 'safety-alerts');
  const severe = safety?.build(ctx);
  if (safety && !ids.includes(safety.id) && severe && 'items' in severe && (severe.items as { severity?: string }[]).some((item) => item.severity === 'high')) ids.push(safety.id);
  return ids;
}
