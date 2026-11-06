import { z } from 'zod';
import { aboutField, moduleField } from '../module';
import { sources } from '../sources';

export const noteExcerpt = z.object({
  type: z.literal('noteExcerpt'),
  module: moduleField,
  about: aboutField,
  title: z.string(),
  items: z.array(z.object({
    noteId: z.string(),
    // Note type, author and time
    heading: z.string(),
    // A few sentences quoted word for word from the note
    excerpt: z.string(),
    // Why the excerpt matters now, if known
    why: z.string().optional(),
    // The whole note, shown behind "Read more". The server fills it from the chart.
    fullText: z.string().optional(),
    sources,
  })),
}).describe('The parts of clinical notes that matter now, quoted, with the full note a click away.');
