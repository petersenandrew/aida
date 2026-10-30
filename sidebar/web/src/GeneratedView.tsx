import type { ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import type { NurseContext } from '@app/contracts';
import type { ChartSource, SidebarView } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import { Badge, InfoField, Metric, MetricRow, Panel } from '@app/ui';

// Renders the source links for one fact, given the record ids it cites
type Cite = (refs: string[]) => ReactNode;

// One renderer per catalog component. A new member in uiComponentSchema fails the typecheck here until it has one.
const renderers: { [K in UiComponent['type']]: (component: Extract<UiComponent, { type: K }>, cite: Cite) => ReactNode } = {
  note: (component, cite) => <Panel title={component.title}><div className={`generated-note ${component.tone}`}><p>{component.body}</p>{cite(component.sources)}</div></Panel>,
  fields: (component, cite) => <Panel title={component.title}>{component.items.map((item, index) => <div key={index} className="sourced-row"><InfoField label={item.label} value={item.value} />{cite(item.sources)}</div>)}</Panel>,
  checklist: (component, cite) => <Panel title={component.title}><ul className="generated-checklist">{component.items.map((item, index) => <li key={index} className={item.done ? 'done' : ''}>
    <span>{item.done ? '✓' : '○'}</span><div>{item.label}{item.detail && <small>{item.detail}</small>}</div>{cite(item.sources)}
  </li>)}</ul></Panel>,
  metrics: (component, cite) => <Panel title={component.title}><MetricRow>{component.items.map((item, index) => <div key={index} className={item.abnormal ? 'generated-metric abnormal' : 'generated-metric'}><Metric label={item.label} value={item.value} />{cite(item.sources)}</div>)}</MetricRow></Panel>,
  alerts: (component, cite) => <Panel title={component.title}><ul className="generated-alerts">{component.items.map((item, index) => <li key={index} className={item.severity}><Badge>{item.severity}</Badge><span className="alert-text">{item.text}</span>{cite(item.sources)}</li>)}</ul></Panel>,
};

const render = (component: UiComponent, cite: Cite) => (renderers[component.type] as (component: UiComponent, cite: Cite) => ReactNode)(component, cite);

export function GeneratedView({ view, onOpenSource }: { view: SidebarView; onOpenSource: (location: NurseContext) => void }) {
  const cite: Cite = (refs) => <SourceLinks sources={refs.map((ref) => view.sources[ref]).filter(Boolean)} onOpen={onOpenSource} />;
  return <div className="generated-view">
    <div className="generated-stage">Discharge stage <Badge>{view.stage.stage}</Badge> <small>{Math.round(view.stage.confidence * 100)}% confidence</small></div>
    {view.components.map((component, index) => <div key={index}>{render(component, cite)}</div>)}
  </div>;
}

const placeName = (location: NurseContext) => [location.activity, location.subtab].filter(Boolean).join(' › ');

// One link per EHR place the fact's records live in; hovering lists the records. A fact whose
// citations didn't match the chart is flagged rather than hidden.
function SourceLinks({ sources, onOpen }: { sources: ChartSource[]; onOpen: (location: NurseContext) => void }) {
  if (sources.length === 0) return <span className="source-missing" title="The AI didn't cite a chart record for this. Check it against the chart.">no source</span>;
  const places = new Map<string, { location: NurseContext; labels: string[] }>();
  for (const source of sources) {
    const place = placeName(source.location);
    places.set(place, { location: source.location, labels: [...(places.get(place)?.labels ?? []), source.label] });
  }
  return <span className="source-links">{[...places].map(([place, { location, labels }]) => <button key={place} className="source-link" onClick={() => onOpen(location)} title={`Open ${place}\n${labels.join('\n')}`}>
    <ExternalLink size={10} /> {place}
  </button>)}</span>;
}
