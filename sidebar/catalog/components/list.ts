import { z } from 'zod';
import { card, item, toneField } from '../module';

export const list = card('list', {
  ordered: z.boolean().optional().describe('Numbers instead of bullets, only when order matters.'),
  items: z.array(item({
    text: z.string().describe('One point, e.g. "Acetaminophen · 500 mg tablet".'),
    details: z.array(z.string()).max(2).optional().describe('Up to two short lines under it, e.g. ["Dose: 1,000 mg · Oral", "Every 8 hours"].'),
    tone: toneField.optional().describe('Colors the bullet: warning or critical when it needs action.'),
  })).min(1),
}).describe('Several related points under one topic, such as current medications, blockers or the plan from the notes.');
