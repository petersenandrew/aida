import type { ReactNode } from 'react';
import type { SidebarView, UiComponent } from '@app/contracts/sidebar';
import { Badge, InfoField, Panel } from '@app/ui';

// One renderer per catalog component. A new member in uiComponentSchema fails the typecheck here until it has one.
const renderers: { [K in UiComponent['type']]: (component: Extract<UiComponent, { type: K }>) => ReactNode } = {
  note: (component) => <Panel title={component.title}><p className={`generated-note ${component.tone}`}>{component.body}</p></Panel>,
  fields: (component) => <Panel title={component.title}>{component.items.map((item, index) => <InfoField key={index} label={item.label} value={item.value} />)}</Panel>,
};

const render = (component: UiComponent) => (renderers[component.type] as (component: UiComponent) => ReactNode)(component);

export function GeneratedView({ view }: { view: SidebarView }) {
  return <div className="generated-view">
    <div className="generated-stage">Discharge stage <Badge>{view.stage.stage}</Badge> <small>{Math.round(view.stage.confidence * 100)}% confidence</small></div>
    {view.components.map((component, index) => <div key={index}>{render(component)}</div>)}
  </div>;
}
