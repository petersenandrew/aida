// The components the compose model can pick from, one file each in ./components. Each schema's
// descriptions are sent to the model, so write them as guidance on when to use the component.
// To add a component: add a file, list it here, and add a renderer in sidebar/web/src/GeneratedView.tsx.
import { z } from 'zod';
import { alerts } from './components/alerts';
import { checklist } from './components/checklist';
import { fields } from './components/fields';
import { metrics } from './components/metrics';
import { note } from './components/note';

export const uiComponentSchema = z.discriminatedUnion('type', [note, fields, checklist, metrics, alerts]);

export type UiComponent = z.infer<typeof uiComponentSchema>;
