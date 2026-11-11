import { z } from 'zod';
import { card, item } from '../module';

export const textBlock = card('textBlock', {
  items: z.array(item({
    text: z.string().describe('One short paragraph, main message first. Wrap the key values in **double asterisks** to bold them, e.g. "Temperature changed from **37.8 °C to 37.2 °C**."'),
  })).min(1).max(4),
}).describe('A short summary in a few paragraphs, each linking to its source, for connected information such as what changed or the plan. Use a list instead when the points are independent.');
