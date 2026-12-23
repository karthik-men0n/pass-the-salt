# Pass the Salt

You would like the salt. It is at the other end of the table, and twelve relatives are in between.

Someone once needed 248 nodes to sync a to-do list. We needed twelve relatives to pass the salt.
Each one is a real [Inngest](https://www.inngest.com) feature doing its real job.

| # | Relative | Feature | What they do |
| --- | --- | --- | --- |
| 1 | Mum | Debounce | Waits until you stop asking, then hears it once |
| 2 | Grandpa | Fail fast | Refuses ketchup with a `NonRetriableError` |
| 3 | Dad | Fan-out | Sends eleven relatives one question each |
| 4 | Quiet nephew | Batching | Answers for five full mouths with one nod |
| 5 | Great-gran | Priority | Plain sprouts jump the queue, salty ham doesn't |
| 6 | The twins | Concurrency key | One person at a time, per table |
| 7 | Cousin | Invoke | A kitchen errand with its own ten retries |
| 8 | Toddler | Durable steps | Drops it and retries; nobody else starts over |
| 9 | Uncle | Sleep and cancel | Naps for four seconds; "never mind" cancels the run |
| 10 | Aunt | Throttle | One thing every two seconds, with a story |
| 11 | Grandma | Wait for event | Holds on for "please" for up to 30 seconds |
| 12 | The in-law | Experiment and scoring | Hands it over or slides it, scored by your "thank you" |

The whole family is in [`src/inngest/functions.ts`](src/inngest/functions.ts).

## Run it

You need Node 22 or newer and pnpm.

```sh
pnpm install
pnpm dinner
```

Open http://localhost:3000 to eat, and http://localhost:8288 to watch the runs. Ctrl+C stops both.

## Check it

With dinner running, `pnpm check` plays five dinners at once and tests every relative.

To check a live site, give it the address. It joins as a visitor, so it needs no keys:

```sh
SITE=https://your-site.example pnpm check
```

## Put it online

1. Import the repo in [Vercel](https://vercel.com/new). The defaults are right.
2. Add the [Inngest integration for Vercel](https://app.inngest.com/settings/integrations/vercel/connect)
   and pick the project. It sets `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY`, and tells Inngest about
   each deployment.
3. In the Vercel project, turn off Deployment Protection so Inngest can reach the site.
4. Redeploy, so the site picks up the keys.

## Good to know

The salt moves when a step really runs. The page keeps each line on screen for at least 0.9 seconds
so you can read it, so it can trail the run by a moment.
