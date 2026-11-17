import { createHash } from 'node:crypto';
import { Router, type Response } from 'express';
import type { NurseContext, PatientChart } from '@app/contracts';
import { cardsRequestSchema, cardsResponseSchema, composeRequestSchema, dischargeStageLabels, dischargeStages, sidebarPayloadSchema, type DebugStep, type LockedCard, type StageAssessment } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import { composeModule, composeView, firstThenRest } from './composeView';
import { debugEnabled, record, traced } from './debug';
import { assessDischargeStage, ruleBasedStage } from './dischargeStage';
import { EhrNotFoundError, ehrClient } from './ehrClient';
import type { ModelClient, SidebarModels } from './model';
import { topicAvailable, type ModuleContext } from './modules';
import { buildCards, chartPatient, stagesOf } from './payload';
import { optionalTopics } from './research';
import { toSnapshot, type PatientSnapshot } from './snapshot';
import { chartSources, recordTimes, recordVersions, resolveSources } from './sources';

const placeOf = (tab: NurseContext) => [tab.activity, tab.subtab].filter(Boolean).join(' / ');
const stageIndex = (stage: StageAssessment) => dischargeStages.indexOf(stage.stage);

// A stage the nurse confirmed, with the rules' indicators; the model's judgement only proposes
const confirmed = (snapshot: PatientSnapshot, index: number, detected?: StageAssessment): StageAssessment => {
  const stage = dischargeStages[index];
  if (detected?.stage === stage) return detected;
  return { ...ruleBasedStage(snapshot), stage, confidence: 1, rationale: 'Confirmed by the nurse.' };
};

type Built = { key: string; components: UiComponent[] };

// cacheViews: false composes every view afresh, so the demo replays its progress on each visit
export function createSidebarRouter(models: SidebarModels, { cacheViews = true } = {}) {
  const sidebarRouter = Router();
  // Latest detected stage per patient, reused until the chart snapshot changes
  const stages = new Map<string, { key: string; stage: StageAssessment }>();
  // Composed cards per patient, context, tab, stage, removed and locked cards, reused while the chart is unchanged
  const views = new Map<string, Built>();

  sidebarRouter.get('/health', (_req, res) => {
    res.json({ side: 'sidebar', ok: true });
  });

  sidebarRouter.get('/patients/:patientId/context', async (req, res) => {
    try {
      const [chart, practitioners] = await Promise.all([ehrClient.getPatientChart(req.params.patientId), ehrClient.getPractitioners()]);
      res.json({ chart, practitioners });
    } catch (error) {
      if (!(error instanceof EhrNotFoundError)) throw error;
      res.status(404).json({ error: 'Patient not found' });
    }
  });

  // The work every route shares: the request's bookkeeping, the chart, and the detected stage.
  // run() answers with its result, or the error. When streaming, the answer is one JSON line per
  // event (composeEventSchema): progress lines from job.progress, then the payload or an error.
  function handle(res: Response, patientId: string, what: string, run: (job: Job) => Promise<object>, stream = false) {
    const steps: DebugStep[] = [];
    const label = `${patientId} ${what}`;
    // The component cancels a request when the nurse moves on; stop its model calls too
    const cancel = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) cancel.abort();
    });
    if (stream) {
      res.set({ 'content-type': 'application/x-ndjson', 'cache-control': 'no-cache' });
      res.flushHeaders();
    }
    const job: Job = {
      steps,
      label,
      progress: (message) => {
        if (stream) res.write(`${JSON.stringify({ event: 'progress', message })}\n`);
      },
      stage: (assessment) => {
        if (stream && !res.writableEnded && !cancel.signal.aborted) res.write(`${JSON.stringify({ event: 'stage', stage: stageIndex(assessment), label: dischargeStageLabels[assessment.stage] })}\n`);
      },
      load: async () => {
        const [chart, practitioners] = await Promise.all([ehrClient.getPatientChart(patientId), ehrClient.getPractitioners()]);
        const snapshot = toSnapshot(chart, practitioners);
        const key = JSON.stringify(snapshot);
        const cached = stages.get(patientId);
        let detecting: Promise<StageAssessment>;
        if (cached?.key === key) {
          detecting = Promise.resolve(cached.stage);
          record(steps, label, { task: 'discharge-stage', model: models.stage.id, cached: true, ms: 0, output: cached.stage });
        } else {
          detecting = assessDischargeStage(traced(models.stage, steps, label, cancel.signal), snapshot).then((stage) => {
            stages.set(patientId, { key, stage });
            return stage;
          });
          // Awaited by the route; this only keeps a failure from going unhandled if the route fails first
          detecting.catch(() => {});
        }
        return { chart, snapshot, key, detecting, model: traced(models.compose, steps, label, cancel.signal) };
      },
    };
    const fail = (status: number, error: string) => {
      if (stream) res.end(`${JSON.stringify({ event: 'error', error, debug: debugEnabled ? steps : undefined })}\n`);
      else res.status(status).json({ error, debug: debugEnabled ? steps : undefined });
    };
    run(job).then((body) => {
      const full = { ...body, debug: debugEnabled ? steps : undefined };
      if (stream) res.end(`${JSON.stringify({ event: 'payload', payload: full })}\n`);
      else res.json(full);
    }).catch((error) => {
      if (error instanceof EhrNotFoundError) return fail(404, 'Patient not found');
      if (cancel.signal.aborted) return console.log(`[${label}] cancelled by the sidebar`);
      // traced already logged model failures
      if (!steps.some((step) => step.error)) console.error(error);
      fail(502, error instanceof Error ? error.message : 'Sidebar request failed');
    });
  }

  // Checks citations and logs what was dropped, then builds the component's cards and records
  function finish(job: Job, ctx: ModuleContext, chart: PatientChart, composed: UiComponent[]) {
    const index = chartSources(chart);
    const { components, invalid, dropped } = resolveSources(composed, index);
    const problems = [...ctx.warnings, ...(dropped ? [`Citations: dropped ${dropped} fact(s) without a valid source${invalid.length ? `; ids not in the chart: ${invalid.join(', ')}` : ''}`] : [])];
    for (const message of problems) console.log(`[${job.label}] ${message}`);
    return buildCards(components, ctx.snapshot, index, recordTimes(chart), recordVersions(chart));
  }

  // The sidebar's cards for the nurse's tab, in the component's payload shape
  sidebarRouter.post('/patients/:patientId/compose', (req, res) => {
    const parsed = composeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid compose request', details: parsed.error.flatten() });
      return;
    }
    const { patientId } = req.params;
    const { context, tab, stage, lockedCards, removedCardIds } = parsed.data;
    handle(res, patientId, placeOf(tab), async (job) => {
      job.progress('Retrieving patient records ...');
      const { chart, snapshot, key, detecting, model } = await job.load();
      // A stage the nurse confirmed is composed for at once. On first load the stage is the
      // detected one: composing starts with the rules' estimate while the model judges it. A patient
      // seen before, with the chart unchanged, already has its detected stage, so the first load
      // can be answered from the cache too.
      const known = stages.get(patientId);
      const seen = stage === null && known?.key === key ? known.stage : null;
      let ctx: ModuleContext = { snapshot, stage: stage !== null ? confirmed(snapshot, stage) : seen ?? ruleBasedStage(snapshot), workflow: context, tab, known: new Set(chartSources(chart).keys()), warnings: [] };
      if (stage === null && !seen) job.progress('Identifying care stage ...');
      // On a first load the header shows the stage as soon as it's detected, before the cards
      if (seen) job.stage(seen);
      else if (stage === null) detecting.then(job.stage, () => {});
      const viewStage = stage ?? (seen ? stageIndex(seen) : null);
      const viewKey = JSON.stringify([patientId, context, tab.activity, tab.subtab, viewStage, [...removedCardIds].sort(), lockedCards]);
      const cached = cacheViews ? views.get(viewKey) : undefined;
      let components: UiComponent[];
      if (cached?.key === key && viewStage !== null) {
        components = cached.components;
        record(job.steps, job.label, { task: 'compose-view', model: model.id, cached: true, ms: 0 });
      } else {
        job.progress('Organizing information for this tab ...');
        const onModule = (component: UiComponent) => job.progress(`Prepared ${component.title}`);
        const composed = stage === null
          ? await composeWhileDetecting(model, ctx, detecting, removedCardIds, lockedCards, onModule)
          : { ctx, components: await composeView(model, ctx, removedCardIds, lockedCards, onModule) };
        ctx = composed.ctx;
        components = composed.components;
        views.set(JSON.stringify([patientId, context, tab.activity, tab.subtab, stageIndex(ctx.stage), [...removedCardIds].sort(), lockedCards]), { key, components });
      }
      const detected = await detecting;
      const { cards, records } = finish(job, ctx, chart, components);
      const current = stageIndex(ctx.stage);
      return sidebarPayloadSchema.parse({
        patient: chartPatient(chart, snapshot),
        stages: stagesOf(current, records),
        stage: current,
        context,
        cards,
        optionalTopics: optionalTopics(context).map((topic) => ({ topic, available: topicAvailable(ctx, topic) })),
        detectedStage: stageIndex(detected),
        asOf: snapshot.asOf,
      });
    }, true);
  });

  // Add Card: one card per picked topic, or "not found" when the chart has nothing for it
  sidebarRouter.post('/patients/:patientId/cards', (req, res) => {
    const parsed = cardsRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cards request' });
      return;
    }
    const { patientId } = req.params;
    const { context, tab, stage, topics, existingCards } = parsed.data;
    handle(res, patientId, `add ${topics.join(', ')}`, async (job) => {
      const { chart, snapshot, model } = await job.load();
      const ctx: ModuleContext = { snapshot, stage: confirmed(snapshot, stage), workflow: context, tab, known: new Set(chartSources(chart).keys()), warnings: [] };
      const written = await firstThenRest(topics, (topic) => composeModule(model, ctx, topic, undefined, existingCards));
      // Two topics can land on the same card; keep one
      const unique = written.filter((component, index): component is UiComponent => component !== null && written.findIndex((other) => other?.module === component.module) === index);
      const { cards, records } = finish(job, ctx, chart, unique);
      const notFound = topics.filter((_topic, index) => !written[index] || !cards.some((card) => card.id === written[index]!.module));
      return cardsResponseSchema.parse({ cards, records, notFound });
    });
  });

  // The stage the chart points to now, for the EHR to propose after the chart changes
  sidebarRouter.get('/patients/:patientId/stage', (req, res) => {
    handle(res, req.params.patientId, 'stage', async (job) => {
      const detected = await (await job.load()).detecting;
      return { stage: stageIndex(detected), assessment: detected };
    });
  });

  return sidebarRouter;
}

type Job = {
  steps: DebugStep[];
  label: string;
  // A progress line for the component's retrieval feedback; dropped when the request isn't streamed
  progress: (message: string) => void;
  // The detected care stage, for the component's header while the cards are still being written
  stage: (assessment: StageAssessment) => void;
  load: () => Promise<{ chart: PatientChart; snapshot: PatientSnapshot; key: string; detecting: Promise<StageAssessment>; model: ModelClient }>;
};

// First load: composes with the rules' stage while the model judges it, so the stage call doesn't hold
// up the cards. When the model agrees the compose carries on; when it doesn't, that compose is
// stopped and redone with the model's stage.
async function composeWhileDetecting(model: ModelClient, ctx: ModuleContext, detecting: Promise<StageAssessment>, removed: string[], locked: LockedCard[], onModule: (component: UiComponent) => void) {
  const early = new AbortController();
  const held: UiComponent[] = [];
  let settled = false;
  const draft = composeView({ id: model.id, generateObject: (request) => model.generateObject({ ...request, abortSignal: early.signal }) }, ctx, removed, locked,
    (component) => (settled ? onModule(component) : held.push(component)));
  draft.catch(() => {});
  let stage: StageAssessment;
  try {
    stage = await detecting;
  } catch (error) {
    early.abort();
    throw error;
  }
  if (stage.stage === ctx.stage.stage) {
    settled = true;
    held.forEach(onModule);
    return { ctx: { ...ctx, stage }, components: await draft };
  }
  early.abort();
  console.log(`[${ctx.snapshot.patient.id}] discharge-stage is ${stage.stage}, not the rules' ${ctx.stage.stage}; composing again`);
  const redo: ModuleContext = { ...ctx, stage, warnings: [] };
  return { ctx: redo, components: await composeView(model, redo, removed, locked, onModule) };
}
