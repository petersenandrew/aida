import { z } from 'zod';
import { card, item } from '../module';

export const list = card('list', {
  items: z.array(item({
    title: z.string().describe('The finding, medication, instruction or point itself, as one complete concise phrase.'),
    detail: z.string().optional().describe('One concise supporting line.'),
    date: z.string().optional().describe('When it was charted, copied from the record: "2026-10-31" or "2026-10-31T08:30:00".'),
  })).min(1),
}).describe('List: several related informational points under one topic, such as current medications, what changed, or the plan from the notes.');
