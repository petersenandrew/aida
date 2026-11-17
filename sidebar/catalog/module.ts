import { z } from 'zod';
import { sources } from './sources';

// Every card is one of the design team's approved templates (sidebar/component), drawn in the same
// card: a category label and glow, the title, the template, and a Source sentence. The server turns
// these into the component's payload (sidebar/server/src/payload.ts). "module" and "about" stay on
// the server side: the id the component pins, locks and removes cards by, and the question a locked
// card answers, so it can be regenerated from newer chart data.
export const moduleField = z.string().describe('A short kebab-case id naming what the card is about, e.g. "discharge-plan". Reuse the id of a locked card.');
export const aboutField = z.string().describe('The question the card answers, in under 12 words and without today\'s values, so it can be regenerated from newer chart data.');

// The six approved categories. The component pairs each with its fixed label and glow colors.
export const categories = ['background', 'clinical', 'care', 'education', 'discharge', 'updates'] as const;
export const categoryLabels: Record<(typeof categories)[number], string> = {
  background: 'Patient Background',
  clinical: 'Clinical Status & Safety',
  care: 'Treatment & Care',
  education: 'Education & Support',
  discharge: 'Discharge & Coordination',
  updates: 'Updates & Changes',
};
export const categoryField = z.enum(categories).describe('From the whole card\'s content and purpose. background: history, reason for admission, contacts. clinical: vitals, labs, results, safety. care: treatments, medications, orders, care team, lines. education: teaching and family support. discharge: discharge plan, milestones, services, appointments. updates: what changed recently. Not an urgency signal.');

// One fact the card shows; every fact cites the records it came from
export const item = <T extends z.ZodRawShape>(shape: T) => z.object({ ...shape, sources });

// A card holding one template. "items" is every template's list of facts.
export const card = <K extends string, T extends z.ZodRawShape>(type: K, shape: T) => z.object({
  type: z.literal(type),
  module: moduleField,
  about: aboutField,
  category: categoryField,
  title: z.string().describe('1 to 3 words.'),
  ...shape,
});
