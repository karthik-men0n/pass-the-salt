/** The twelve seats, in the order the request (1 to 6) and then the salt (7 to 12) travels. */
export const family = [
  { id: "mum", name: "Mum", face: "👩🏽‍🦱", primitive: "Debounce", does: "Waits until you stop asking, then hears it once." },
  { id: "grandpa", name: "Grandpa", face: "👴🏼", primitive: "Fail fast", does: "Refuses anything that isn't salt. No appeals, no retries." },
  { id: "dad", name: "Dad", face: "🧔🏽", primitive: "Fan-out", does: "Asks everyone at the table, one question each." },
  { id: "nephew", name: "Quiet nephew", face: "👦🏻", primitive: "Batching", does: "Answers for everyone with their mouth full, in one nod." },
  { id: "greatgran", name: "Great-gran", face: "👵🏿", primitive: "Priority", does: "Moves the blandest dinner to the front of the queue." },
  { id: "twins", name: "The twins", face: "👧🏾👧🏾", primitive: "Concurrency key", does: "One shaker per table, one person at a time." },
  { id: "cousin", name: "Cousin", face: "🏃🏾", primitive: "Invoke", does: "Goes to the kitchen on a separate errand with its own retries." },
  { id: "toddler", name: "Toddler", face: "👶🏽", primitive: "Durable steps", does: "Drops it and tries again. Nobody else starts over." },
  { id: "uncle", name: "Uncle", face: "😴", primitive: "Sleep & cancel", does: "Nods off holding it. “Never mind” wakes him." },
  { id: "aunt", name: "Aunt", face: "👩🏻‍🦰", primitive: "Throttle", does: "Passes one thing per story, and she has stories." },
  { id: "grandma", name: "Grandma", face: "👵🏽", primitive: "Wait for event", does: "Holds on until she hears the magic word." },
  { id: "inlaw", name: "The in-law", face: "🤵🏻", primitive: "Experiment", does: "Hands it over or slides it. Your thanks is the score." },
] as const;

export type SeatId = (typeof family)[number]["id"];
