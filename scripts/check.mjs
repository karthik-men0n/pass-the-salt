// Plays five real dinners at once and checks what every relative did.
// Needs `pnpm dinner` running in another terminal. Takes about 50 seconds.
// To check a live site instead, set SITE to its address. It joins as a visitor, so it needs no keys.
import { subscribe } from "inngest/realtime";

const site = (process.env.SITE ?? "http://localhost:3000").replace(/\/+$/, "");
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function sitDown() {
  const tableId = crypto.randomUUID();
  const lines = [];
  const token = await fetch(`${site}/api/token?tableId=${tableId}`).then((response) => response.json());
  if (!token.key) throw new Error(`${site} gave no token, so nobody can listen to the table`);
  const subscription = await subscribe({
    ...token,
    channel: `table:${tableId}`,
    topics: ["lines"],
    onMessage: (message) => {
      if (message.kind !== "run" && message.data?.who) lines.push({ ...message.data, at: Date.now() });
    },
  });
  const tell = async (say, more = {}) => {
    const response = await fetch(`${site}/api/table`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ say, tableId, ...more }),
    });
    if (!response.ok) throw new Error(`${say} got ${response.status}`);
  };
  const ask = async ({ times = 1, item = "salt", dish = "sprouts" } = {}) => {
    const askedAt = Date.now();
    for (let asks = 1; asks <= times; asks++) {
      await tell("ask", { item, dish, asks, askedAt });
      if (asks < times) await pause(300);
    }
  };
  const until = async (test, seconds, what) => {
    const end = Date.now() + seconds * 1000;
    while (Date.now() < end) {
      const found = lines.find((line) => !line.murmur && test(line));
      if (found) return found;
      await pause(50);
    }
    throw new Error(`waited ${seconds}s for ${what}. Last heard: ${lines.at(-1)?.who}: ${lines.at(-1)?.text}`);
  };
  const by = (who) => lines.filter((line) => line.who === who && !line.murmur);
  return { lines, tell, ask, until, by, leave: () => subscription.close() };
}

const results = [];
const expect = (primitive, ok, saw) => results.push({ primitive, ok: Boolean(ok), saw });
const gaps = (lines) => lines.slice(1).map((line, i) => line.at - lines[i].at);
const turnsAt = (table) => table.lines.filter((line) => line.who === "twins" && line.text.includes("turn"));
const turnOf = (table) => turnsAt(table).findIndex((line) => line.text.includes("YOUR")) + 1;

async function politeDinner() {
  const table = await sitDown();
  await table.ask({ times: 4 });
  await table.until((line) => line.waitingFor === "please", 45, "Grandma to ask for a please");
  await pause(1500);
  const early = table.by("inlaw").length;
  await table.tell("please");
  const end = await table.until((line) => line.ending, 15, "the salt");
  await table.until((line) => line.waitingFor === "thank-you", 15, "the in-law to look hopeful");
  await pause(1000);
  await table.tell("thank-you");
  await table.until((line) => line.text === "They like me.", 10, "the in-law to glow");
  await pause(1500);

  const { by } = table;
  const murmurs = table.lines.filter((line) => line.murmur && !line.text.endsWith("turn"));
  const nap = gaps(by("uncle"))[0];
  const aunt = by("aunt");
  expect("Debounce", by("mum").length === 1 && by("mum")[0].text.includes("All 4"), `4 asks, Mum spoke ${by("mum").length}×`);
  expect("Fan-out", new Set(murmurs.map((line) => line.who)).size === 11, `${murmurs.length} separate answers`);
  expect("Batching", by("nephew").length === 1 && by("nephew")[0].text.includes("5"), `${by("nephew").length} nod: ${by("nephew")[0]?.text}`);
  expect("Invoke", by("cousin").length === 3 && by("grandpa").length === 1, `Cousin made ${by("cousin").length} trips, Grandpa was asked ${by("grandpa").length}×`);
  expect("Durable steps", by("toddler").length === 2 && by("dad").length === 1, `Toddler tried ${by("toddler").length}×, Dad only asked ${by("dad").length}×`);
  expect("Sleep", nap >= 3500 && nap < 9000, `Uncle slept ${(nap / 1000).toFixed(1)}s`);
  expect("Throttle", aunt.length === 3 && aunt[2].text.includes("The salt") && gaps(aunt).every((gap) => gap > 1500), `gaps of ${gaps(aunt).map((gap) => `${(gap / 1000).toFixed(1)}s`).join(" and ")}, salt last`);
  expect("Wait for event", early === 0 && end.ending === "seasoned", `nothing moved until "please", then: ${end.text}`);
  expect("Experiment", by("inlaw").length === 3, `"${by("inlaw")[0]?.text}" then "${by("inlaw").at(-1)?.text}"`);
  expect("Total time", end.seconds <= 45, `${end.seconds}s from first ask to seasoned`);
  table.leave();
  return table;
}

async function hamDinner() {
  const table = await sitDown();
  await table.ask({ dish: "ham" });
  await table.until((line) => line.who === "cousin", 45, "the cousin");
  await table.tell("never-mind");
  const end = await table.until((line) => line.ending, 10, "the salt to go back");
  await pause(5000);
  const after = table.lines.filter((line) => line.at > end.at && !line.murmur).map((line) => line.who);
  expect("Cancel errands", end.ending === "cancelled" && after.length === 0, `Cousin was mid-errand, then heard from: ${after.join(", ") || "nobody"}`);
  table.leave();
  return table;
}

async function ketchupDinner() {
  const table = await sitDown();
  await table.ask({ item: "ketchup" });
  const end = await table.until((line) => line.ending, 20, "a refusal");
  await pause(4000);
  expect("Fail fast", end.ending === "refused" && table.by("grandpa").length === 1 && table.by("dad").length === 0, `"${end.text}" said ${table.by("grandpa").length}×, no retries`);
  table.leave();
}

async function cancelledDinner() {
  const table = await sitDown();
  await table.ask();
  await table.until((line) => line.who === "uncle", 45, "Uncle to doze off");
  await pause(1000);
  await table.tell("never-mind");
  const end = await table.until((line) => line.ending, 10, "the salt to go back");
  await pause(6000);
  const snoring = table.by("uncle")[0]?.text.includes("zzz") && !table.by("uncle").some((line) => line.text.includes("asleep"));
  expect("Cancel", end.ending === "cancelled" && snoring && table.by("aunt").length === 0, `"${end.text}" mid-nap, and the salt never reached Aunt`);
  table.leave();
}

async function rudeDinner() {
  const table = await sitDown();
  await table.ask();
  await table.until((line) => line.waitingFor === "please", 45, "Grandma");
  const end = await table.until((line) => line.ending, 40, "Grandma to give up");
  expect("Wait, timed out", end.ending === "put-back", `"${end.text}"`);
  table.leave();
}

const started = Date.now();
const settled = await Promise.allSettled([politeDinner(), hamDinner(), ketchupDinner(), cancelledDinner(), rudeDinner()]);
for (const dinner of settled) if (dinner.status === "rejected") expect("Dinner finished", false, dinner.reason.message);

const [polite, ham] = settled.map((dinner) => dinner.value);
if (polite && ham) {
  expect("Priority", turnOf(polite) <= 2 && turnOf(ham) >= 4, `sprouts got turn ${turnOf(polite)} of 5, ham got turn ${turnOf(ham)}`);
  const turns = turnsAt(polite);
  const overlap = turnsAt(ham).some((line) => line.at > turns[0].at && line.at < turns.at(-1).at);
  expect("Concurrency key", gaps(turns).every((gap) => gap >= 750) && overlap, `one turn at a time (closest ${Math.min(...gaps(turns))}ms), two tables side by side: ${overlap}`);
}

for (const { primitive, ok, saw } of results) console.log(`${ok ? "PASS" : "FAIL"}  ${primitive.padEnd(16)} ${saw}`);
const failed = results.filter((result) => !result.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed, ${Math.round((Date.now() - started) / 1000)}s`);
process.exit(failed ? 1 : 0);
