import { eventType, staticSchema } from "inngest";

/** Every visitor gets their own table, so every event says which table it belongs to. */
type AtTable = { tableId: string };

export type Dish = "sprouts" | "ham";
type Request = AtTable & { item: string; dish: Dish; askedAt: number };

// What you do
export const saltAsked = eventType("salt/asked", {
  schema: staticSchema<Request & { asks: number }>(),
});
export const pleaseSaid = eventType("salt/please", { schema: staticSchema<AtTable>() });
export const neverMind = eventType("salt/never-mind", { schema: staticSchema<AtTable>() });
export const thankYou = eventType("salt/thank-you", { schema: staticSchema<AtTable>() });

// What the family does
export const saltRequested = eventType("salt/requested", { schema: staticSchema<Request>() });
export const relativeAsked = eventType("salt/relative.asked", {
  schema: staticSchema<AtTable & { relative: string }>(),
});
export const relativeAnswered = eventType("salt/relative.answered", {
  schema: staticSchema<AtTable & { relative: string }>(),
});
export const everyoneAnswered = eventType("salt/everyone.answered", {
  schema: staticSchema<AtTable & { answers: number }>(),
});
export const shakerWanted = eventType("salt/shaker.wanted", {
  schema: staticSchema<AtTable & { guest: string; dish: string }>(),
});
export const shakerEmpty = eventType("salt/shaker.empty", { schema: staticSchema<AtTable>() });
export const auntHasSomething = eventType("salt/aunt.has-something", {
  schema: staticSchema<AtTable & { thing: string }>(),
});
