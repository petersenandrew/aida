import { z } from 'zod';
import { card, item } from '../module';

export const calendar = card('calendar', {
  items: z.array(item({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('e.g. "2026-11-10".'),
    time: z.string().regex(/^\d{2}:\d{2}$/).optional().describe('24-hour, e.g. "09:30".'),
    title: z.string().describe('e.g. "Orthopedic clinic visit".'),
    detail: z.string().optional().describe('Who it is with or what it is for, a few words.'),
  })).min(1),
}).describe('Dated events on a week strip the nurse can browse, such as follow-up appointments or home health visits.');
