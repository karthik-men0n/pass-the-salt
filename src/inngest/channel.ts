import { realtime } from "inngest/realtime";
import { z } from "zod";

export const line = z.object({
  /** Who is speaking: a seat id from the family list, or "you". */
  who: z.string(),
  text: z.string(),
  /** A quiet reply shown on the relative's own place card. */
  murmur: z.boolean().optional(),
  /** Someone is waiting for you to say something. */
  waitingFor: z.enum(["please", "thank-you"]).optional(),
  /** Dinner is over for this request. */
  ending: z.enum(["seasoned", "refused", "cancelled", "put-back"]).optional(),
  seconds: z.number().optional(),
});
export type Line = z.infer<typeof line>;

/** One live channel per table. The page listens to it; the family talks on it. */
export const dinnerTable = realtime.channel({
  name: ({ tableId }: { tableId: string }) => `table:${tableId}`,
  topics: { lines: { schema: line } },
});
