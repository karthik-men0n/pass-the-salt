import { getClientSubscriptionToken } from "inngest/react";
import { z } from "zod";
import { inngest } from "@/inngest/client";
import { dinnerTable } from "@/inngest/channel";

/** Lets a page listen to its own table. Table ids are random, so they work like a private link. */
export async function GET(request: Request) {
  const tableId = z.uuid().safeParse(new URL(request.url).searchParams.get("tableId"));
  if (!tableId.success) return Response.json({ error: "Which table?" }, { status: 400 });

  const token = await getClientSubscriptionToken(inngest, {
    channel: dinnerTable({ tableId: tableId.data }),
    topics: ["lines"],
  });
  return Response.json(token);
}
