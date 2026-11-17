import { z } from 'zod';
import { card, item } from '../module';

export const info = card('info', {
  items: z.array(item({
    label: z.string().describe('A meaningful label, e.g. "Estimated discharge".'),
    value: z.string().describe('A concise factual value, e.g. "11/12/2026".'),
    status: z.string().optional().describe('A source-backed status drawn as a pill, e.g. "Delivered" or "Pending". It counts as the second data field. Not an explanation.'),
  })).min(1),
}).describe('Info Row: a label and a concise value, plus at most one status, aligned for scanning comparable attributes such as the discharge plan, pertinent labs or orders.');
