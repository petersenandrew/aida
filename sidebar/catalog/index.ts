// The components the sidebar can draw, one file each in ./components, every one inside the same
// card (module.ts). The server's module library (sidebar/server/src/modules.ts) fills them, by rules
// or with the model.
// To add a component: add a file, list it here, and add a renderer in sidebar/web/src/GeneratedView.tsx.
import { z } from 'zod';
import { calendar } from './components/calendar';
import { checklist } from './components/checklist';
import { infoRow } from './components/infoRow';
import { list } from './components/list';
import { metricGrid } from './components/metricGrid';
import { textBlock } from './components/textBlock';
import { tracker } from './components/tracker';

import { toneField } from './module';

export { categories, categoryLabels } from './module';

export const uiComponentSchema = z.discriminatedUnion('type', [infoRow, textBlock, list, metricGrid, checklist, tracker, calendar]);

export type UiComponent = z.infer<typeof uiComponentSchema>;
export type Category = UiComponent['category'];
export type Tone = z.infer<typeof toneField>;
