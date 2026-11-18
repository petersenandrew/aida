import type { NurseContext, PatientChart } from '@app/contracts';
import { dischargeStageLabels, dischargeStages, type ChartSource, type PayloadCard, type PayloadRecord } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import type { PatientSnapshot } from './snapshot';

// Turns checked cards into the aida component's payload (sidebar/component/data-contract.js):
// each card names the records it cites, every fact links its first source, and every cited record
// is listed with the EHR place it lives in, which the component's Source sentence links to.

const placeOf = (location: NurseContext) => [location.activity, location.subtab].filter(Boolean).join(' › ');
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// A metric reading from the chart: the latest one a tile cites, and the series it belongs to
type Point = { id: string; at: string; value: number };
type Reading = { code: string; display: string; unit: string; points: Point[]; point: Point };

export function buildCards(components: UiComponent[], snapshot: PatientSnapshot, index: Map<string, ChartSource>, times: Map<string, string>, versions: Map<string, string>) {
  const cited = new Set<string>();
  // Ticking a checklist item writes that EHR task, so an item must be one, with the chart's done state
  const tasks = new Map(snapshot.tasks.map((task) => [task.id, task]));
  const readings = new Map<string, Reading>();
  for (const series of [...snapshot.detail.vitalHistory, ...snapshot.detail.labHistory]) {
    for (const point of series.points) readings.set(point.id, { ...series, point });
  }
  const unique = components.filter((component, at) => components.findIndex((other) => other.module === component.module) === at);
  const cards = unique.flatMap((listed): PayloadCard[] => {
    const component = listed.type === 'checklist' ? { ...listed, items: listed.items.flatMap((item) => {
      const task = item.sources.find((id) => tasks.has(id));
      return task ? [{ ...item, done: tasks.get(task)!.completed, sources: [task] }] : [];
    }) } : listed;
    if (component.items.length === 0) return [];
    const sourceIds = [...new Set(component.items.flatMap((item) => item.sources))];
    const base = { id: component.module, title: component.title, about: component.about, category: component.category, type: component.type, sourceIds };
    const card: PayloadCard = (() => {
      switch (component.type) {
        case 'info': return { ...base, rows: component.items.map(({ label, value, status, sources }) => ({ label, value, status, sourceId: sources[0] })) };
        case 'list': return { ...base, items: component.items.map(({ title, detail, date, sources }) => ({ title, detail, date: date || times.get(sources[0]), sourceId: sources[0] })) };
        case 'checklist': return { ...base, tasks: component.items.map(({ title, done, sources }) => ({ id: sources[0], title, done, sourceId: sources[0] })) };
        case 'tracker': return { ...base, nodes: component.items.map(({ label, status, statusLabel, date, sources }) => ({ label, status, statusLabel, date, sourceId: sources[0] })) };
        case 'calendar': return { ...base, events: component.items.map(({ title, date, status, sources }) => ({ title, date, status, sourceId: sources[0] })) };
        case 'metric': return { ...base, metrics: component.items.map((item, position) => metricOf(item, position, readings, times)) };
      }
    })();
    for (const id of sourceIds) cited.add(id);
    for (const metric of card.metrics ?? []) for (const point of metric.series) cited.add(point.id);
    return [card];
  });
  const records: PayloadRecord[] = [...cited].flatMap((id) => {
    const source = index.get(id);
    if (!source) return [];
    const at = times.get(id);
    return [{ id, label: source.label, value: source.label, sourceTitle: placeOf(source.location), sourceDocumentId: placeOf(source.location), date: at?.slice(0, 10), timestamp: at, location: source.location, recordId: source.recordId, version: versions.get(id) ?? '' }];
  });
  return { cards, records };
}

// A tile shows the reading it cites, as charted, with the chart's own earlier readings for its trend.
// Blood pressure cites a systolic and a diastolic reading and pairs them by time.
function metricOf(item: Extract<UiComponent, { type: 'metric' }>['items'][number], position: number, readings: Map<string, Reading>, times: Map<string, string>) {
  const found = item.sources.map((id) => readings.get(id)).filter((reading): reading is Reading => Boolean(reading));
  const systolic = found.find((reading) => /systolic/i.test(reading.display));
  const diastolic = found.find((reading) => /diastolic/i.test(reading.display));
  const at = (time: string) => ({ date: time.slice(0, 10), time: time.slice(11, 16) });
  if (systolic && diastolic) {
    const below = new Map(diastolic.points.map((point) => [point.at, point]));
    const series = systolic.points.flatMap((point) => (below.has(point.at) ? [{ id: point.id, value: `${point.value}/${below.get(point.at)!.value}`, ...at(point.at) }] : []));
    return { key: 'bp', label: item.label, value: `${systolic.point.value}/${diastolic.point.value}`, unit: systolic.unit, ...at(systolic.point.at), series };
  }
  const reading = found[0];
  if (reading && (!item.unit || item.unit === reading.unit)) {
    return { key: slug(reading.code || reading.display), label: item.label, value: String(reading.point.value), unit: reading.unit, ...at(reading.point.at), series: reading.points.filter((point) => point.at <= reading.point.at).map((point) => ({ id: point.id, value: String(point.value), ...at(point.at) })) };
  }
  // Not a charted reading (e.g. a 24-hour total): no trend to draw
  const time = times.get(item.sources[0]) ?? '';
  return { key: `${slug(item.label)}-${position}`, label: item.label, value: item.value, unit: item.unit ?? '', ...at(time), series: [] };
}

// The component's stage list: one entry per stage dot. Every record sits at the current stage, so
// none counts as a later snapshot.
export function stagesOf(current: number, records: PayloadRecord[]) {
  return dischargeStages.map((stage, index) => ({ label: dischargeStageLabels[stage], records: index === current ? records : [] }));
}

// The cards' records plus any the component already has, by id
export const mergeRecords = (...lists: PayloadRecord[][]) => [...new Map(lists.flat().map((record) => [record.id, record])).values()];

export const chartPatient = (chart: PatientChart, snapshot: PatientSnapshot) => ({ id: chart.patient.id, name: snapshot.patient.name, mrn: chart.patient.mrn });
