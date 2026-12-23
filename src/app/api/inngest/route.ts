import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { functions } from "@/inngest/functions";

// Every step is short, so a request that runs this long (in seconds) is stuck
export const maxDuration = 60;

export const { GET, POST, PUT } = serve({ client: inngest, functions });
