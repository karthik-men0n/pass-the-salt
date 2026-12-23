import { z } from "zod";
import { inngest } from "@/inngest/client";
import { neverMind, pleaseSaid, saltAsked, thankYou } from "@/inngest/events";

const tableId = z.uuid();

/** Everything a visitor can say at the table. */
const remark = z.discriminatedUnion("say", [
  z.object({
    say: z.literal("ask"),
    tableId,
    item: z.enum(["salt", "ketchup"]),
    dish: z.enum(["sprouts", "ham"]),
    asks: z.number().int().min(1).max(99),
    askedAt: z.number(),
  }),
  z.object({ say: z.literal("please"), tableId }),
  z.object({ say: z.literal("never-mind"), tableId }),
  z.object({ say: z.literal("thank-you"), tableId }),
]);

export async function POST(request: Request) {
  const parsed = remark.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Pardon?" }, { status: 400 });

  const said = parsed.data;
  if (said.say === "ask") {
    const { say: _, ...request } = said;
    await inngest.send(saltAsked.create(request));
  } else {
    const events = { please: pleaseSaid, "never-mind": neverMind, "thank-you": thankYou };
    await inngest.send(events[said.say].create({ tableId: said.tableId }));
  }
  return Response.json({ ok: true });
}
