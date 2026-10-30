import { z } from 'zod';
import { sources } from '../sources';

export const note = z.object({
  type: z.literal('note'),
  title: z.string(),
  body: z.string().describe('One or two sentences.'),
  tone: z.enum(['info', 'warning']).describe('warning for something the nurse should act on.'),
  sources,
}).describe('A short callout: a summary, reminder or heads-up.');
