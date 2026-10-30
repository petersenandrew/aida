import type { ReactNode } from 'react';
import type { SidebarView } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import { Badge, InfoField, Metric, MetricRow, Panel } from '@app/ui';

// One renderer per catalog component. A new member in uiComponentSchema fails the typecheck here until it has one.
const renderers: { [K in UiComponent['type']]: (component: Extract<UiComponent, { type: K }>) => ReactNode } = {
  note: (component) => <Panel title={component.title}><p className={`generated-note ${component.tone}`}>{component.body}</p></Panel>,
  fields: (component) => <Panel title={component.title}>{component.items.map((item, index) => <InfoField key={index} label={item.label} value={item.value} />)}</Panel>,
  checklist: (component) => <Panel title={component.title}><ul className="generated-checklist">{component.items.map((item, index) => <li key={index} className={item.done ? 'done' : ''}>
    <span>{item.done ? '✓' : '○'}</span><div>{item.label}{item.detail && <small>{item.detail}</small>}</div>
  </li>)}</ul></Panel>,
  metrics: (component) => <Panel title={component.title}><MetricRow>{component.items.map((item, index) => <div key={index} className={item.abnormal ? 'generated-metric abnormal' : 'generated-metric'}><Metric label={item.label} value={item.value} /></div>)}</MetricRow></Panel>,
  alerts: (component) => <Panel title={component.title}><ul className="generated-alerts">{component.items.map((item, index) => <li key={index} className={item.severity}><Badge>{item.severity}</Badge>{item.text}</li>)}</ul></Panel>,
};

const render = (component: UiComponent) => (renderers[component.type] as (component: UiComponent) => ReactNode)(component);

export function GeneratedView({ view }: { view: SidebarView }) {
  return <div className="generated-view">
    <div className="generated-stage">Discharge stage <Badge>{view.stage.stage}</Badge> <small>{Math.round(view.stage.confidence * 100)}% confidence</small></div>
    {view.components.map((component, index) => <div key={index}>{render(component)}</div>)}
  </div>;
}
