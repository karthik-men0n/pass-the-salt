import { eventType, experiment, NonRetriableError, RetryAfterError } from "inngest";
import { createScorer } from "inngest/experimental";
import { z } from "zod";
import { family } from "../family";
import { inngest } from "./client";
import {
  auntHasSomething,
  nephewNodded,
  neverMind,
  pleaseSaid,
  relativeAsked,
  relativeMumbled,
  saltAsked,
  saltRequested,
  shakerEmpty,
  shakerWanted,
  thankYou,
} from "./events";
import { say } from "./say";

const everyoneButDad = family.filter((relative) => relative.id !== "dad");
// Inngest's free plan batches up to five events, so five of them have their mouths full
const mouthsFull = ["mum", "greatgran", "toddler", "uncle", "aunt"];
const otherPlates = ["The gravy", "The crisps", "The gammon", "The dog"];

// Inngest announces it when "never mind" cancels the dinner
const dinnerCancelled = eventType("inngest/function.cancelled", {
  schema: z.object({
    function_id: z.string(),
    event: z.object({ data: z.object({ tableId: z.string() }) }),
  }),
});
// Errands are runs of their own, so each one has to stop too. They wait for the dinner to be
// cancelled first: an errand that stopped before it would look like a failure to the dinner.
const stopWithDinner = [
  {
    event: dinnerCancelled,
    if: "async.data.function_id == 'pass-the-salt-pass-the-salt' && async.data.event.data.tableId == event.data.tableId",
  },
];

// 1. Mum · Debounce: ask as often as you like, she hears it once
export const mumHearsYou = inngest.createFunction(
  {
    id: "mum-hears-you",
    triggers: [saltAsked],
    debounce: { key: "event.data.tableId", period: "2s" },
  },
  async ({ event, step }) => {
    const { asks, ...request } = event.data;

    await step.run("mum-looks-up", () =>
      say(
        request.tableId,
        "mum",
        asks > 1 ? `I heard you the first time. All ${asks} of them.` : `${request.item}? I'll send word.`,
      ),
    );

    await step.sendEvent("mum-sends-word", saltRequested.create(request));
  },
);

// The dinner itself: one durable run from Grandpa to your plate
export const passTheSalt = inngest.createFunction(
  {
    id: "pass-the-salt",
    triggers: [saltRequested],
    // 9. "Never mind" stops everything, even while Uncle is asleep
    cancelOn: [{ event: neverMind, match: "data.tableId" }],
    onFailure: async ({ event, error, step }) => {
      const { tableId } = event.data.event.data;
      await step.run("grandpa-explains", () =>
        say(tableId, "grandpa", error.message, { ending: "refused" }),
      );
    },
  },
  async ({ event, step, group, defer, attempt }) => {
    const { tableId, item, dish, askedAt } = event.data;

    // 2. Grandpa · Fail fast: asking again won't turn ketchup into salt
    await step.run("grandpa-checks-the-request", async () => {
      if (item !== "salt") throw new NonRetriableError(`${item}? Not in this house.`);
      await say(tableId, "grandpa", "Salt. Fine. Salt is allowed.");
    });

    // 3. Dad · Fan-out: one question per relative
    await step.run("dad-clears-his-throat", () =>
      say(tableId, "dad", "IS ANYBODY USING THE SALT?"),
    );
    await step.sendEvent(
      "dad-asks-everyone",
      everyoneButDad.map(({ id }) => relativeAsked.create({ tableId, relative: id })),
    );
    await step.waitForEvent("nephew-nods", {
      event: nephewNodded,
      match: "data.tableId",
      timeout: "10s",
    });

    // 5 and 6. Great-gran and the twins decide whose turn it is
    await step.sendEvent(
      "others-want-it-too",
      otherPlates.map((guest) => shakerWanted.create({ tableId, guest, dish: "salty already" })),
    );
    await step.run("great-gran-checks-your-plate", () =>
      say(
        tableId,
        "greatgran",
        dish === "sprouts"
          ? "Plain sprouts? Straight to the front, you poor thing."
          : "Ham is salty already. Back of the queue.",
      ),
    );
    await step.invoke("wait-for-your-turn", {
      function: twinsGuardTheShaker,
      data: { tableId, guest: "you", dish },
    });

    // 7. Cousin · Invoke: a separate errand with its own retries
    await step.invoke("cousin-goes-to-the-kitchen", {
      function: refillTheShaker,
      data: { tableId },
    });

    // 8. Toddler · Durable steps: only this step runs again
    await step.run("toddler-carries-the-salt", async () => {
      if (attempt === 0) {
        await say(tableId, "toddler", "I carry it! I carry it! I… oh.");
        throw new RetryAfterError("The toddler dropped the salt", "1s");
      }
      await say(tableId, "toddler", "Again! (Nobody else had to start over.)");
    });

    // 9. Uncle · Sleep: costs nothing while he snores
    await step.run("uncle-takes-the-salt", () => say(tableId, "uncle", "Lovely. I'll just… zzz."));
    await step.sleep("uncle-nods-off", "4s");
    await step.run("uncle-wakes-up", () => say(tableId, "uncle", "I wasn't asleep."));

    // 10. Aunt · Throttle: she is allowed one thing every two seconds, and the salt is third
    for (const thing of ["gravy", "bread", "salt"]) {
      await step.invoke(`aunt-passes-the-${thing}`, {
        function: auntPassesOneThing,
        data: { tableId, thing },
      });
    }

    // 11. Grandma · Wait for event: no please, no salt
    await step.run("grandma-raises-an-eyebrow", () =>
      say(tableId, "grandma", "And what do we say?", { waitingFor: "please" }),
    );
    const please = await step.waitForEvent("wait-for-please", {
      event: pleaseSaid,
      match: "data.tableId",
      timeout: "30s",
    });
    if (please === null) {
      await step.run("grandma-puts-it-back", () =>
        say(tableId, "grandma", "Then we'll try again when we've found our manners.", {
          ending: "put-back",
        }),
      );
      return { status: "put-back" };
    }

    // 12. The in-law · Experiment: two ways to deliver, scored by your thanks
    const { variant, experimentRef } = await group.experiment("salt-delivery", {
      variants: {
        handed: () =>
          step.run("hand-it-over", () =>
            say(tableId, "inlaw", "With both hands. Eye contact. Like we practised."),
          ),
        slid: () =>
          step.run("slide-it-down", () =>
            say(tableId, "inlaw", "*slides it the length of the table, saloon style*"),
          ),
      },
      select: experiment.weighted({ handed: 50, slid: 50 }),
    });
    defer("listen-for-thanks", {
      function: inLawListensForThanks,
      data: { tableId },
      experiment: experimentRef,
    });

    const seconds = await step.run("season-the-food", async () => {
      const took = Math.round((Date.now() - askedAt) / 1000);
      await say(tableId, "you", `The ${dish} ${dish === "ham" ? "is" : "are"} seasoned.`, {
        ending: "seasoned",
        seconds: took,
      });
      return took;
    });

    return { status: "seasoned", variant, seconds };
  },
);

// 3. Everyone Dad asked answers for themselves
export const relativeReplies = inngest.createFunction(
  { id: "relative-replies", triggers: [relativeAsked] },
  async ({ event, step }) => {
    const { tableId, relative } = event.data;

    const mouthFull = mouthsFull.includes(relative);

    await step.run("answer-dad", () =>
      say(tableId, relative, mouthFull ? "Mmf." : "Go ahead.", { murmur: true }),
    );

    if (mouthFull) {
      await step.sendEvent("tell-the-nephew", relativeMumbled.create({ tableId, relative }));
    }
  },
);

// 4. Quiet nephew · Batching: five mouthfuls, one nod
export const nephewNodsOnce = inngest.createFunction(
  {
    id: "nephew-nods-once",
    triggers: [relativeMumbled],
    batchEvents: { maxSize: mouthsFull.length, timeout: "3s", key: "event.data.tableId" },
  },
  async ({ events, step }) => {
    const { tableId } = events[0].data;

    await step.run("nod", () =>
      say(tableId, "nephew", `*one nod, on behalf of ${events.length} full mouths*`),
    );

    await step.sendEvent("all-clear", nephewNodded.create({ tableId, answers: events.length }));
  },
);

// 5. Great-gran · Priority and 6. The twins · Concurrency key: one shaker per table, blandest first
export const twinsGuardTheShaker = inngest.createFunction(
  {
    id: "twins-guard-the-shaker",
    triggers: [shakerWanted],
    cancelOn: stopWithDinner,
    concurrency: { key: "event.data.tableId", limit: 1 },
    priority: { run: "event.data.dish == 'sprouts' ? 120 : 0" },
  },
  async ({ event, step }) => {
    const { tableId, guest } = event.data;

    await step.run("take-a-turn", async () => {
      if (guest === "you") await say(tableId, "twins", "One at a time! OK. YOUR turn.");
      else await say(tableId, "twins", `${guest}’s turn`, { murmur: true });
      await new Promise((done) => setTimeout(done, 800));
    });
  },
);

// 7. Cousin · Invoke: fails twice without bothering the rest of dinner
const wrongJars = ["It's empty! Back in a sec. …That was sugar.", "…That was flour."];

export const refillTheShaker = inngest.createFunction(
  { id: "refill-the-shaker", retries: 10, triggers: [shakerEmpty], cancelOn: stopWithDinner },
  async ({ event, step, attempt }) => {
    const { tableId } = event.data;

    await step.run("find-the-salt", async () => {
      if (attempt < wrongJars.length) {
        await say(tableId, "cousin", wrongJars[attempt]);
        throw new RetryAfterError("Wrong jar", "1s");
      }
      await say(tableId, "cousin", "Salt! I read the label this time.");
    });
  },
);

// 10. Aunt · Throttle: one thing every two seconds, however much you need it
const stories: Record<string, string> = {
  gravy: "Here's the gravy. Now, this was 1987…",
  bread: "Here's the bread. So the ferry has ALREADY left…",
  salt: "…and that's how I met Keith. Oh! The salt.",
};

export const auntPassesOneThing = inngest.createFunction(
  {
    id: "aunt-passes-one-thing",
    triggers: [auntHasSomething],
    cancelOn: stopWithDinner,
    throttle: { key: "event.data.tableId", limit: 1, period: "2s" },
  },
  async ({ event, step }) => {
    const { tableId, thing } = event.data;
    await step.run("tell-a-story", () => say(tableId, "aunt", stories[thing]));
  },
);

// 12. The in-law · Scorer: did that delivery earn a thank you?
export const inLawListensForThanks = createScorer(
  inngest,
  { id: "in-law-listens-for-thanks", schema: z.object({ tableId: z.string() }) },
  async ({ event, step }) => {
    const { tableId } = event.data;

    await step.run("look-hopeful", () =>
      say(tableId, "inlaw", "…was that all right?", { waitingFor: "thank-you" }),
    );
    const thanks = await step.waitForEvent("wait-for-thanks", {
      event: thankYou,
      match: "data.tableId",
      timeout: "60s",
    });
    if (thanks !== null) {
      await step.run("glow", () => say(tableId, "inlaw", "They like me."));
    } else {
      await step.run("put-the-kettle-on", () =>
        say(tableId, "inlaw", "…no, that's fine. I'll just put the kettle on."),
      );
    }

    return { name: "said-thank-you", value: thanks !== null };
  },
);

// "Never mind" cancelled the run, so somebody has to tell the table
export const saltGoesBack = inngest.createFunction(
  {
    id: "salt-goes-back",
    triggers: [
      { event: dinnerCancelled, if: "event.data.function_id == 'pass-the-salt-pass-the-salt'" },
    ],
  },
  async ({ event, step }) => {
    await step.run("wake-uncle", () =>
      say(event.data.event.data.tableId, "uncle", "Hm? Never mind? Right you are.", {
        ending: "cancelled",
      }),
    );
  },
);

export const functions = [
  mumHearsYou,
  passTheSalt,
  relativeReplies,
  nephewNodsOnce,
  twinsGuardTheShaker,
  refillTheShaker,
  auntPassesOneThing,
  inLawListensForThanks,
  saltGoesBack,
];
