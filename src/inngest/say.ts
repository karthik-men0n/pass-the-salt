import { dinnerTable, type Line } from "./channel";
import { inngest } from "./client";

/** A relative says something out loud, and it shows up on the page. */
export const say = (tableId: string, who: string, text: string, more: Partial<Line> = {}) =>
  inngest.realtime.publish(dinnerTable({ tableId }).lines, { who, text, ...more });
