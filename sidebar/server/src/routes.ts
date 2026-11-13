import { createHash } from 'node:crypto';
import { Router, type Response } from 'express';
import type { NurseContext, PatientChart } from '@app/contracts';
import { moduleRequestSchema, moduleResponseSchema, sidebarViewSchema, viewRequestSchema, type ChartSource, type DebugStep, type ModuleIntent, type StageAssessment } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import { composeModule, composeView } from './composeView';
import { debugEnabled, emit, record, subscribe, traced } from './debug';
import { assessDischargeStage, ruleBasedStage } from './dischargeStage';
import { EhrNotFoundError, ehrClient } from './ehrClient';
import type { ModelClient, SidebarModels } from './model';
import type { ModuleContext } from './modules';
import { toSnapshot } from './snapshot';
import { chartSources, markNew, recordTimes, resolveSources } from './sources';

type Built = { key: string; stage: StageAssessment; components: UiComponent[]; sources: Record<string, ChartSource>; generatedAt: string };

const placeOf = (context: NurseContext) => [context.activity, context.subtab].filter(Boolean).join(' / ');

// cacheViews: false composes every view afresh, so the demo replays its stream on each visit
export function createSidebarRouter(models: SidebarModels, { cacheViews = true } = {}) {
  const sidebarRouter = Router();
  // Latest stage per patient, reused until the chart snapshot changes
  const stages = new Map<string, { key: string; stage: StageAssessment }>();
  // Composed views per patient, tab, removed and kept modules, reused while the chart and the stage they were built from are unchanged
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

  // Live progress for the sidebar's debug panel, one JSON event per line. 404 tells the panel debug is off.
  sidebarRouter.get('/debug/events', (req, res) => {
    if (!debugEnabled) {
      res.status(404).json({ error: 'Debug is off' });
      return;
    }
    res.set({ 'content-type': 'application/x-ndjson', 'cache-control': 'no-cache' });
    res.flushHeaders();
    const send = (event: object) => res.write(`${JSON.stringify(event)}\n`);
    send({ at: new Date().toISOString(), source: 'server', kind: 'info', message: `Connected · stage model ${models.stage.id} · compose model ${models.compose.id}` });
    const unsubscribe = subscribe(send);
    req.on('close', unsubscribe);
  });

  let requestCount = 0;

  // The work both routes share: the request's bookkeeping, the chart, and the discharge stage.
  // run() answers the request with its result, or with the error the way the sidebar expects. When
  // streaming, the answer is one JSON line per event (see viewStreamEventSchema) and job.send adds
  // lines before the result.
  function handle(res: Response, patientId: string, what: string, refresh: boolean, run: (job: Job) => Promise<object>, stream = false) {
    const steps: DebugStep[] = [];
    const label = `${patientId} ${what}`;
    const requestId = `r${++requestCount}`;
    const started = performance.now();
    // The sidebar drops a request when the nurse switches tabs first; stop its model calls too
    const cancel = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) cancel.abort();
    });
    if (stream) {
      res.set({ 'content-type': 'application/x-ndjson', 'cache-control': 'no-cache' });
      res.flushHeaders();
    }
    const send = (event: object) => res.write(`${JSON.stringify(event)}\n`);
    // A failure the way the sidebar expects it: an error line when streaming, otherwise a status
    const fail = (status: number, error: string, debug?: DebugStep[]) => {
      if (stream) res.end(`${JSON.stringify({ event: 'error', error, debug })}\n`);
      else res.status(status).json({ error, debug });
    };
    const job: Job = { steps, label, refresh, send: stream ? send : undefined, load: async (context) => {
      emit({ patientId, kind: 'start', step: `${requestId}:chart`, message: 'Fetching chart from EHR' });
      const [chart, practitioners] = await Promise.all([ehrClient.getPatientChart(patientId), ehrClient.getPractitioners()]);
      const snapshot = toSnapshot(chart, practitioners);
      const key = JSON.stringify(snapshot);
      emit({ patientId, kind: 'done', step: `${requestId}:chart`, message: `Chart fetched · snapshot ${key.length.toLocaleString()} chars` });
      const cached = stages.get(patientId);
      // ctx starts with the stage known now: the cached one, or the rules' while the model judges it
      let assessing: Promise<StageAssessment>;
      let known: StageAssessment;
      if (!refresh && cached?.key === key) {
        known = cached.stage;
        assessing = Promise.resolve(known);
        record(steps, label, { task: 'discharge-stage', model: models.stage.id, cached: true, ms: 0, output: known });
        emit({ patientId, kind: 'info', message: `discharge-stage reused from cache (chart unchanged): ${known.stage}` });
      } else {
        known = ruleBasedStage(snapshot);
        assessing = assessDischargeStage(traced(models.stage, steps, label, patientId, requestId, cancel.signal), snapshot).then((stage) => {
          stages.set(patientId, { key, stage });
          return stage;
        });
        // Awaited by the route; this only keeps a failure from going unhandled if the route fails first
        assessing.catch(() => {});
      }
      const ctx: ModuleContext = { snapshot, stage: known, context, warnings: [] };
      return { chart, key, chartVersion: createHash('sha1').update(key).digest('hex').slice(0, 12), assessing, ctx, model: traced(models.compose, steps, label, patientId, requestId, cancel.signal) };
    } };
    emit({ patientId, kind: 'info', message: `Request ${requestId} for ${what}${refresh ? ' (refresh)' : ''}` });
    run(job).then((body) => {
      const full = { ...body, debug: debugEnabled ? steps : undefined };
      if (stream) res.end(`${JSON.stringify({ event: 'view', view: full })}\n`);
      else res.json(full);
      emit({ patientId, kind: 'info', message: `Sent ${what} · ${Math.round(performance.now() - started)} ms total` });
    }).catch((error) => {
      if (error instanceof EhrNotFoundError) {
        fail(404, 'Patient not found');
        return;
      }
      if (cancel.signal.aborted) {
        emit({ patientId, kind: 'info', message: `Request ${requestId} cancelled by the sidebar` });
        return;
      }
      // traced already logged model failures; send the steps so the debug panel can show them
      if (!steps.some((step) => step.error)) console.error(error);
      const message = error instanceof Error ? error.message : 'Sidebar request failed';
      // Uses the chart step so it also ends that spinner when the EHR fetch is what failed
      emit({ patientId, kind: 'error', step: `${requestId}:chart`, message: `Request failed: ${message}` });
      fail(502, message, debugEnabled ? steps : undefined);
    });
  }

  // Validates citations, and logs them and the modules' warnings to the terminal and debug panel
  function finish(job: Job, patientId: string, ctx: ModuleContext, chart: PatientChart, composed: UiComponent[]) {
    const { components, sources, invalid, unsourced } = resolveSources(composed, chartSources(chart));
    const problems = [...ctx.warnings, ...(invalid.length || unsourced ? [`Citations: ${unsourced} item(s) without a valid source${invalid.length ? `; ids not in the chart: ${invalid.join(', ')}` : ''}`] : [])];
    for (const message of problems) {
      console.log(`[${job.label}] ${message}`);
      emit({ patientId, kind: 'error', message });
    }
    return { components, sources, generatedAt: new Date().toISOString() };
  }

  sidebarRouter.post('/patients/:patientId/view', (req, res) => {
    const parsed = viewRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid view request', details: parsed.error.flatten() });
      return;
    }
    const { patientId } = req.params;
    const { context, hidden, kept, seenThrough } = parsed.data;
    // ?refresh=true is the sidebar's refresh button: skip the caches and ask the models again.
    // ?stream=1 sends each module as soon as it's written, then the finished view.
    handle(res, patientId, placeOf(context), req.query.refresh === 'true', async (job) => {
      const { chart, key, chartVersion, assessing, ctx, model } = await job.load(context);
      const times = recordTimes(chart);
      const viewKey = JSON.stringify([patientId, context.activity, context.subtab, [...hidden].sort(), kept]);
      const cached = views.get(viewKey);
      // A view built from an older stage (e.g. after a refresh on another tab) is stale even if the
      // chart isn't. With the chart unchanged the stage is cached, so this await doesn't wait.
      let view: Built;
      if (cacheViews && !job.refresh && cached?.key === key && cached.stage === await assessing) {
        view = cached;
        record(job.steps, job.label, { task: 'compose-view', model: model.id, cached: true, ms: 0, output: { components: view.components } });
        emit({ patientId, kind: 'info', message: 'compose-view reused from cache (chart and stage unchanged)' });
      } else {
        const index = chartSources(chart);
        const onModule = job.send && ((component: UiComponent) => {
          const { components: [resolved], sources } = resolveSources([component], index);
          job.send!({ event: 'module', component: markNew([resolved], times, seenThrough)[0], sources });
        });
        const { stage, ctx: used, components } = await composeWhileAssessing(patientId, model, ctx, assessing, hidden, kept, onModule);
        view = { key, stage, ...finish(job, patientId, used, chart, components) };
        views.set(viewKey, view);
      }
      const { stage } = view;
      // Marked after the cache: what is new depends on the nurse, not just the chart
      const components = markNew(view.components, times, seenThrough);
      return sidebarViewSchema.parse({ patientId, patient: { name: ctx.snapshot.patient.name, mrn: chart.patient.mrn }, context, stage, components, sources: view.sources, chartVersion, asOf: ctx.snapshot.asOf, generatedAt: view.generatedAt });
    }, req.query.stream === '1');
  });

  // One module the nurse asked for in their own words. Not cached: each ask is its own question.
  sidebarRouter.post('/patients/:patientId/modules', (req, res) => {
    const parsed = moduleRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid module request' });
      return;
    }
    const { patientId } = req.params;
    const { context, request, seenThrough } = parsed.data;
    handle(res, patientId, `module "${request.slice(0, 40)}"`, false, async (job) => {
      const { chart, chartVersion, assessing, ctx, model } = await job.load(context);
      ctx.stage = await assessing;
      const component = await composeModule(model, ctx, request);
      const built = finish(job, patientId, ctx, chart, component ? [component] : []);
      const [marked] = markNew(built.components, recordTimes(chart), seenThrough);
      return moduleResponseSchema.parse({ patientId, component: marked ?? null, sources: built.sources, chartVersion, generatedAt: built.generatedAt });
    });
  });

  return sidebarRouter;
}

type Job = {
  steps: DebugStep[];
  label: string;
  refresh: boolean;
  // Adds a line to a streamed answer; undefined when the request isn't streamed
  send?: (event: object) => void;
  // ctx.stage is the stage known at once; "assessing" settles with the model's judgement
  load: (context: NurseContext) => Promise<{ chart: PatientChart; key: string; chartVersion: string; assessing: Promise<StageAssessment>; ctx: ModuleContext; model: ReturnType<typeof traced> }>;
};

// Composes with the stage known at once while the model judges it, so the stage call doesn't hold up
// the view. Modules wait until the stage is settled: when the model agrees, they go out and the
// compose carries on; when it doesn't, that compose is stopped and redone with the model's stage.
async function composeWhileAssessing(patientId: string, model: ModelClient, ctx: ModuleContext, assessing: Promise<StageAssessment>, hidden: string[], kept: ModuleIntent[], onModule?: (component: UiComponent) => void) {
  const early = new AbortController();
  const held: UiComponent[] = [];
  let settled = false;
  const draft = composeView({ id: model.id, generateObject: (request) => model.generateObject({ ...request, abortSignal: early.signal }) }, ctx, hidden, kept,
    onModule && ((component) => (settled ? onModule(component) : held.push(component))));
  draft.catch(() => {});
  let stage: StageAssessment;
  try {
    stage = await assessing;
  } catch (error) {
    early.abort();
    throw error;
  }
  if (stage.stage === ctx.stage.stage) {
    settled = true;
    if (onModule) held.forEach(onModule);
    return { stage, ctx, components: await draft };
  }
  early.abort();
  emit({ patientId, kind: 'info', message: `discharge-stage is ${stage.stage}, not the rules' ${ctx.stage.stage}; composing again` });
  const redo: ModuleContext = { ...ctx, stage, warnings: [] };
  return { stage, ctx: redo, components: await composeView(model, redo, hidden, kept, onModule) };
}
