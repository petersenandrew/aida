import { z } from 'zod';
import type { DischargeStage } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import type { ModelClient } from './model';
import { isPrimary, listedFor, renderModule, sidebarModules, type ModuleContext, type SidebarModule } from './modules';

// What the nurse most needs at each stage, so the view shifts as the patient moves toward discharge.
const stageFocus: Record<DischargeStage, string> = {
  admitted: 'Admission safety and workup: out-of-range vitals and labs, running infusions and IV medications, allergies, code status, isolation, and results still pending.',
  treating: 'Response to treatment: vital and lab trends, active medications, open orders.',
  planning: 'Discharge preparation alongside ongoing care: open checklist items, the expected discharge date, teaching and follow-up still needed.',
  ready: 'Getting the patient out the door: the remaining checklist items, held discharge orders and prescriptions, follow-up appointments.',
  discharged: 'A short summary of the stay.',
};

const maxModules = 6;
// Modules from other pages the view may add, so it stays about the open page
const maxSupplements = 2;

const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';

// Picks the modules for the page the nurse has open, mostly ones about that page, and has the model
// write the ones that need judgment. Everything else is built by rules (see modules.ts).
export async function composeView(model: ModelClient, ctx: ModuleContext, hidden: string[]): Promise<UiComponent[]> {
  const summaries = new Map(sidebarModules.map((module) => [module.id, module.summary(ctx)]));
  // Model-written modules from other pages are left out: their input would crowd the prompt. They can still be added by hand.
  const candidates = sidebarModules.filter((module) => !hidden.includes(module.id) && summaries.get(module.id) && (!module.ai || isPrimary(module, ctx.context) || module.id === 'safety-alerts'));
  if (candidates.length === 0) return [];
  const primary = (module: SidebarModule) => isPrimary(module, ctx.context);
  const writers = candidates.filter((module) => module.ai);
  const schema = z.object({
    modules: z.array(z.enum(candidates.map((module) => module.id) as [string, ...string[]])).describe('Ids of the modules to show, most important first.'),
    ...Object.fromEntries(writers.map((module) => [module.id, module.ai!.output.optional().describe(`Content for "${module.id}", only if it is in "modules".`)])),
  });
  let result: { modules: string[] } & Record<string, unknown>;
  try {
    ({ object: result } = await model.generateObject({
      task: 'compose-view',
      system: [
        'You arrange a nurse-facing sidebar for an inpatient EHR. It is made of modules: pick 3 to 6 from "modules", most important first.',
        `The sidebar is about the page the nurse has open, so most picks must be modules with "primary": true. Add at most ${maxSupplements} others, only when the discharge-stage focus makes them urgent.`,
        'Modules with "write" need content from you: for each one you pick, fill the field named by its id as "write" says, using only its "input". Every "sources" list holds the "id" values of the records that directly state the fact.',
        'Modules without "write" are filled from the chart automatically; just list their ids.',
        'Answer with JSON matching the schema.',
      ].join(' '),
      prompt: JSON.stringify({
        page: ctx.context,
        stage: { stage: ctx.stage.stage, rationale: ctx.stage.rationale },
        focus: stageFocus[ctx.stage.stage],
        modules: candidates.map((module) => ({
          id: module.id,
          title: module.title,
          about: module.description,
          primary: primary(module),
          now: summaries.get(module.id),
          ...(module.ai ? { write: module.ai.instructions, input: module.ai.input(ctx) } : {}),
        })),
      }),
      schema,
      fallback: () => ({ modules: fallbackPicks(ctx, candidates) }),
    }) as { object: typeof result });
  } catch (error) {
    if (isAbort(error)) throw error;
    ctx.warnings.push(`compose-view failed (${error instanceof Error ? error.message : String(error)}); showing rule-based modules`);
    result = { modules: fallbackPicks(ctx, candidates) };
  }

  const picked = [...new Set(result.modules)].flatMap((id) => candidates.filter((module) => module.id === id));
  let supplements = 0;
  const picks = picked.filter((module) => primary(module) || ++supplements <= maxSupplements);
  // However the model chose, the open page leads: top up with its own modules
  const wanted = Math.min(3, candidates.filter(primary).length);
  for (const module of fallbackOrder(ctx, candidates)) {
    if (picks.filter(primary).length >= wanted) break;
    if (primary(module) && !picks.includes(module)) picks.push(module);
  }
  return picks.slice(0, maxModules).flatMap((module) => {
    const component = renderModule(module, ctx, result[module.id]);
    return component ? [component] : [];
  });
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
      schema: module.ai.output.nullable(),
      fallback: () => null,
    });
    return renderModule(module, ctx, object);
  } catch (error) {
    if (isAbort(error)) throw error;
    ctx.warnings.push(`${module.id} failed (${error instanceof Error ? error.message : String(error)}); showing the rule-based version`);
    return renderModule(module, ctx);
  }
}

// The page's own modules in library order, the ones listing it explicitly first (on Summary, the
// ones meant for Summary), then the rest
function fallbackOrder(ctx: ModuleContext, candidates: SidebarModule[]) {
  const explicit = (module: SidebarModule) => listedFor(module, ctx.context);
  return [...candidates.filter(explicit), ...candidates.filter((module) => !explicit(module))];
}

// Without the model: the page brief, the page's own modules, and safety alerts when something is severe
function fallbackPicks(ctx: ModuleContext, candidates: SidebarModule[]) {
  const ids = candidates.some((module) => module.id === 'page-brief') ? ['page-brief'] : [];
  for (const module of fallbackOrder(ctx, candidates)) {
    if (ids.length >= 5) break;
    if (module.id !== 'page-brief' && isPrimary(module, ctx.context) && (ctx.context.activity !== 'Summary' || module.pages !== 'all')) ids.push(module.id);
  }
  const safety = candidates.find((module) => module.id === 'safety-alerts');
  const severe = safety?.build(ctx);
  if (safety && !ids.includes(safety.id) && severe && 'items' in severe && (severe.items as { severity?: string }[]).some((item) => item.severity === 'high')) ids.push(safety.id);
  return ids;
}
