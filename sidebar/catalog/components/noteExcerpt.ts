import { z } from 'zod';
import { moduleField } from '../module';
import { sources } from '../sources';

export const noteExcerpt = z.object({
  type: z.literal('noteExcerpt'),
  module: moduleField,
  title: z.string(),
  items: z.array(z.object({
    noteId: z.string(),
    // Note type, author and time
    heading: z.string(),
    // A few sentences quoted word for word from the note
    excerpt: z.string(),
    // Why the excerpt matters now, if known
    why: z.string().optional(),
    // The whole note, shown behind "Read more"
    fullText: z.string(),
    sources,
  })),
}).describe('The parts of clinical notes that matter now, quoted, with the full note a click away.');
