import { z } from 'zod';
import { card, item } from '../module';

export const checklist = card('checklist', {
  items: z.array(item({
    label: z.string().describe('One clear action.'),
    done: z.boolean(),
    detail: z.string().optional().describe('Owner, deadline or when it was done, e.g. "Case management · due 13:00" or "Completed today 09:41".'),
  })).min(1),
}).describe('Actionable to-dos the nurse can tick off, with a progress ring. The nurse ticking an item only marks it in the sidebar; it does not change the chart.');
