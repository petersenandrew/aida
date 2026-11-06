import { z } from 'zod';

// Every component is one module the model generated. The sidebar pins, locks and removes modules by
// id, and asks the model to regenerate a pinned or locked one from its "about".
export const moduleField = z.string().describe('A short kebab-case id naming what the module is about, e.g. "discharge-barriers". Reuse the id of a kept module.');
export const aboutField = z.string().describe('One line on what this module answers and where its data comes from, so it can be regenerated from newer chart data.');
