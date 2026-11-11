import { z } from 'zod';
import { sources } from './sources';

// Every component is one module the model generated, drawn inside the same card: a category label,
// title, "updated" time, optional status pill, the component, and the sources it came from. The
// sidebar pins, locks and removes modules by id, and asks the model to regenerate a pinned or locked
// one from its "about".
export const moduleField = z.string().describe('A short kebab-case id naming what the module is about, e.g. "discharge-barriers". Reuse the id of a kept module.');
export const aboutField = z.string().describe('One line on what this module answers and where its data comes from, so it can be regenerated from newer chart data.');

// The card's color comes from its category
export const categories = ['discharge', 'background', 'clinical', 'treatment', 'education', 'updates'] as const;
export const categoryLabels: Record<(typeof categories)[number], string> = {
  discharge: 'Discharge & Coordination',
  background: 'Patient Background',
  clinical: 'Clinical Status & Safety',
  treatment: 'Treatment & Care',
  education: 'Education & Support',
  updates: 'Updates & Changes',
};
export const categoryField = z.enum(categories).describe('discharge: discharge plan, milestones, services, appointments. background: history, reason for admission, contacts. clinical: vitals, labs, results, safety. treatment: medications, orders, care team, lines. education: teaching and family support. updates: what changed recently.');

export const toneField = z.enum(['good', 'warning', 'critical', 'neutral']);
// A short state, drawn as a pill on the card or a dot on a row, e.g. "Delivered" (good) or "Not placed" (neutral)
export const statusField = z.object({ label: z.string().describe('One or two words.'), tone: toneField });
export const changedField = z.boolean().optional().describe('Set by the server; leave out.');

// One fact the component shows; every fact cites the records it came from
export const item = <T extends z.ZodRawShape>(shape: T) => z.object({ ...shape, changed: changedField, sources });

// A card holding one component. "items" is every component's list of facts.
export const card = <K extends string, T extends z.ZodRawShape>(type: K, shape: T) => z.object({
  type: z.literal(type),
  module: moduleField,
  about: aboutField,
  category: categoryField,
  title: z.string().describe('1 to 3 words.'),
  status: statusField.optional().describe('A pill for the card as a whole, only when one state sums it up.'),
  updatedAt: z.string().optional().describe('Set by the server; leave out.'),
  ...shape,
});
