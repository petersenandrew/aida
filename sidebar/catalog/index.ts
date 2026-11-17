// The design team's six approved card templates, one file each in ./components, every one inside the
// same card (module.ts). The model fills them, or the server's rules do (sidebar/server/src/modules.ts).
// The component in sidebar/component draws them; the server converts them to its payload.
import { z } from 'zod';
import { calendar } from './components/calendar';
import { checklist } from './components/checklist';
import { info } from './components/info';
import { list } from './components/list';
import { metric } from './components/metric';
import { tracker } from './components/tracker';

export { categories, categoryLabels } from './module';

export const uiComponentSchema = z.discriminatedUnion('type', [info, list, metric, checklist, tracker, calendar]);

export type UiComponent = z.infer<typeof uiComponentSchema>;
export type Category = UiComponent['category'];
