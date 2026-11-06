// The components the sidebar can draw, one file each in ./components. The server's module library
// (sidebar/server/src/modules.ts) fills them, by rules or with the model.
// To add a component: add a file, list it here, and add a renderer in sidebar/web/src/GeneratedView.tsx.
import { z } from 'zod';
import { alerts } from './components/alerts';
import { bullets } from './components/bullets';
import { checklist } from './components/checklist';
import { fields } from './components/fields';
import { metrics } from './components/metrics';
import { note } from './components/note';
import { noteExcerpt } from './components/noteExcerpt';
import { stat } from './components/stat';
import { timeline } from './components/timeline';
import { trend } from './components/trend';

export const uiComponentSchema = z.discriminatedUnion('type', [note, fields, checklist, metrics, stat, bullets, alerts, trend, timeline, noteExcerpt]);

export type UiComponent = z.infer<typeof uiComponentSchema>;
