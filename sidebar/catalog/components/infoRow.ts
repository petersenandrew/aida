import { z } from 'zod';
import { card, item, statusField } from '../module';

export const infoRow = card('infoRow', {
  columns: z.tuple([z.string(), z.string()]).optional().describe('Column headings for the label and value, only when the rows need explaining.'),
  items: z.array(item({
    label: z.string().describe('What the row is, e.g. "Estimated discharge".'),
    value: z.string().describe('The answer, e.g. "Nov 12 2026". "Not available" when the chart has no value.'),
    detail: z.string().optional().describe('A second, smaller data field under the value.'),
    status: statusField.optional().describe('Drawn as a colored dot and word under the value, e.g. "Delivered" (good).'),
  })).min(1),
}).describe('Rows of one label and a value (plus an optional second field or status), aligned for scanning, such as the discharge plan, pertinent labs or orders.');
