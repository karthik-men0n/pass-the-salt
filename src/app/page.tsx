import { family } from "@/family";
import { Dinner } from "./dinner";

export default function Page() {
  return (
    <main>
      <header>
        <h1>Pass the Salt</h1>
        <p>
          Your dinner is bland. The salt is at the other end of the table, and there are twelve
          relatives in between.
        </p>
      </header>

      <Dinner />

      <section className="who" aria-labelledby="who">
        <h2 id="who">Who does what</h2>
        <p>
          Someone once needed 248 nodes to sync a to-do list. We needed twelve relatives to pass the
          salt. Each one is a real Inngest feature.
        </p>
        <ol>
          {family.map((relative) => (
            <li key={relative.id}>
              <b>{relative.primitive}</b>
              <span>
                {relative.name}. {relative.does}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
