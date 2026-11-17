import { z } from 'zod';
import { card, item } from '../module';

export const calendar = card('calendar', {
  items: z.array(item({
    title: z.string().describe('e.g. "Orthopedic clinic 09:30 · Dr. Lee".'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('As charted, e.g. "2026-11-10".'),
    status: z.string().optional().describe('A charted state such as "Booked".'),
  })).min(1),
}).describe('Calendar: dated events on a week strip, such as booked follow-up appointments or home health visits.');
