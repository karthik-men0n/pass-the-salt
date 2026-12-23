"use client";

import { useRealtime } from "inngest/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { family } from "@/family";
import type { Dish } from "@/inngest/events";
import { dinnerTable, type Line } from "@/inngest/channel";

/** Lines can arrive faster than anyone can read, so each one gets at least this long on screen. */
const READING_MS = 900;
/** If the live connection takes longer than this, say so instead of sitting there silently. */
const PATIENCE_MS = 8000;

/** A random table id. crypto.randomUUID() only exists on localhost and https, so this doesn't use it. */
function randomTableId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

const nameOf = (who: string) =>
  who === "you" ? "You" : (family.find((relative) => relative.id === who)?.name ?? "");

export function Dinner() {
  const [tableId, setTableId] = useState("");
  const newTable = useCallback(() => setTableId(randomTableId()), []);
  useEffect(newTable, [newTable]);

  if (tableId) return <Table key={tableId} tableId={tableId} onAgain={newTable} />;
  return (
    <div className="stage">
      <div className="cloth">
        <p>Setting the table…</p>
      </div>
    </div>
  );
}

function Table({ tableId, onAgain }: { tableId: string; onAgain: () => void }) {
  const [dish, setDish] = useState<Dish>("sprouts");
  const [asks, setAsks] = useState(0);
  const [askedItem, setAskedItem] = useState<"salt" | "ketchup" | null>(null);
  const [said, setSaid] = useState<string[]>([]);
  const [trouble, setTrouble] = useState("");
  const askedAt = useRef(0);

  const { connectionStatus, messages } = useRealtime({
    channel: dinnerTable({ tableId }),
    topics: ["lines"] as const,
    token: () => fetch(`/api/token?tableId=${tableId}`).then((response) => response.json()),
    // Several functions talk on this channel, so one of them finishing doesn't end dinner.
    autoCloseOnTerminal: false,
    pauseOnHidden: false,
    historyLimit: null,
  });

  const heard = useMemo(() => {
    const all = messages.all.flatMap((message) => (message.kind === "run" ? [] : [message.data as Line]));
    // After "never mind", ignore anyone who was already halfway through a sentence
    const cancelledAt = all.findIndex((line) => line.ending === "cancelled");
    return cancelledAt === -1 ? all : all.slice(0, cancelledAt + 1);
  }, [messages.all]);
  const lines = usePaced(heard);

  const spoken = lines.filter((line) => !line.murmur);
  const current = spoken.at(-1);
  const ending = spoken.find((line) => line.ending);
  const endedQuietly = ending?.ending === "cancelled" || ending?.ending === "put-back";
  const waitingFor = current?.waitingFor;
  const mumHeard = spoken.length > 0;
  // Until Grandpa speaks there is no dinner to cancel, so "never mind" would go unheard
  const canCancel = heard.some((line) => line.who === "grandpa" && !line.ending);
  const asking = asks > 0 ? askedItem : null;

  async function tell(body: Record<string, unknown>) {
    setTrouble("");
    const response = await fetch("/api/table", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tableId, ...body }),
    }).catch(() => null);
    if (response?.ok) return true;
    setTrouble("Nobody heard that. Try again in a moment.");
    return false;
  }

  // If a message doesn't get through, take it back so the button can be pressed again
  async function ask(item: "salt" | "ketchup") {
    if (asking && asking !== item) return;
    if (asks === 0) {
      askedAt.current = Date.now();
      setAskedItem(item);
    }
    setAsks(asks + 1);
    const sent = await tell({ say: "ask", item, dish, asks: asks + 1, askedAt: askedAt.current });
    if (!sent) setAsks((count) => count - 1);
  }

  async function remark(say: "please" | "never-mind" | "thank-you") {
    setSaid((before) => [...before, say]);
    if (!(await tell({ say }))) setSaid((before) => before.filter((word) => word !== say));
  }

  // Where the request, and then the salt, has got to
  const seat = Math.max(
    -1,
    ...spoken.map((line) => family.findIndex((relative) => relative.id === line.who)),
  );
  const saltAt =
    ending?.ending === "seasoned" ? "you" : ending || seat < 6 ? "kitchen" : family[seat].id;

  // Quiet replies: "Go ahead." or "Mmf." while Dad is asking, then the twins calling out turns
  const answering = seat < 4;
  const queueing = seat >= 4 && seat < 6;
  const murmurOf = (who: string) => {
    if (ending || !(answering || queueing)) return undefined;
    return lines.findLast(
      (line) => line.murmur && line.who === who && !line.text.endsWith("turn") === answering,
    )?.text;
  };

  const ready = connectionStatus === "open";
  const [lostPatience, setLostPatience] = useState(false);
  useEffect(() => {
    setLostPatience(false);
    if (ready) return;
    const timer = setTimeout(() => setLostPatience(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [ready]);
  const alert =
    trouble || (lostPatience ? "The kitchen isn’t answering. Try reloading the page." : "");

  return (
    <>
      <Stage saltAt={saltAt}>
        <div className="end you" data-place="you">
          <span className="plate" aria-hidden>
            {dish === "ham" ? "🍖" : "🥬"}
          </span>
          <b>You</b>
        </div>

        {family.map((relative, index) => (
          <div
            key={relative.id}
            className="seat"
            data-place={relative.id}
            data-speaking={(!endedQuietly && current?.who === relative.id) || undefined}
            data-done={(!ending && index < seat) || undefined}
            style={{ "--seat": index } as React.CSSProperties}
          >
            <span className="face" aria-hidden>
              {relative.face}
            </span>
            <b>{relative.name}</b>
            <small>{relative.primitive}</small>
            {murmurOf(relative.id) && <em>{murmurOf(relative.id)}</em>}
          </div>
        ))}

        <div className="cloth" aria-live="polite">
          {current ? (
            <p key={spoken.length} data-long={current.text.length > 46 || undefined}>
              <b>{nameOf(current.who)}</b>
              {current.text}
            </p>
          ) : (
            <p>
              {asks > 0
                ? "Mum is waiting for you to finish…"
                : ready
                  ? "Everyone is eating."
                  : "Setting the table…"}
            </p>
          )}
        </div>

        <div className="end kitchen" data-place="kitchen">
          <span className="plate" aria-hidden>
            🚪
          </span>
          <b>Kitchen</b>
        </div>
      </Stage>

      <div className="controls">
        {ending ? (
          <Ending line={ending}>
            {ending.ending === "seasoned" && waitingFor === "thank-you" && !said.includes("thank-you") && (
              <button type="button" className="main" onClick={() => remark("thank-you")}>
                Thank you
              </button>
            )}
            <button type="button" onClick={onAgain}>
              Start another dinner
            </button>
          </Ending>
        ) : mumHeard ? (
          <>
            {waitingFor === "please" && (
              <button type="button" className="main" disabled={said.includes("please")} onClick={() => remark("please")}>
                Please
              </button>
            )}
            <button type="button" disabled={!canCancel || said.includes("never-mind")} onClick={() => remark("never-mind")}>
              Never mind
            </button>
          </>
        ) : (
          <>
            <fieldset disabled={asks > 0}>
              <legend>You’re having</legend>
              {(["sprouts", "ham"] as const).map((option) => (
                <label key={option}>
                  <input type="radio" name="dish" checked={dish === option} onChange={() => setDish(option)} />
                  {option === "sprouts" ? "Plain sprouts" : "Salty ham"}
                </label>
              ))}
            </fieldset>
            <button
              type="button"
              className="main ask"
              disabled={!ready || asking === "ketchup"}
              onClick={() => ask("salt")}
            >
              {asks === 0 || asking === "ketchup" ? "Could I have the salt?" : `Salt? (asked ${asks}×)`}
            </button>
            <button type="button" disabled={!ready || asks > 0} onClick={() => ask("ketchup")}>
              {asking === "ketchup" ? "Asked for ketchup…" : "Ask for ketchup"}
            </button>
          </>
        )}
        {alert && <p role="alert">{alert}</p>}
      </div>

      {spoken.length > 0 && (
        <details className="log">
          <summary>Everything said so far ({spoken.length})</summary>
          <ol>
            {spoken.map((line, index) => (
              <li key={index}>
                <b>{nameOf(line.who)}</b> {line.text}
              </li>
            ))}
          </ol>
        </details>
      )}
    </>
  );
}

function Ending({ line, children }: { line: Line; children: React.ReactNode }) {
  const words = {
    seasoned: `Time taken: ${line.seconds} seconds. Distance: two metres.`,
    refused: "Request refused. It was not retried.",
    cancelled: "The salt went back. Everyone stopped where they were.",
    "put-back": "No please, no salt. Grandma waited 30 seconds.",
  };
  return (
    <div className="ending">
      <p>
        <b>{words[line.ending!]}</b>
        {line.ending === "seasoned" && (
          <span>
            The simple version: <code>you.hasSalt = true</code>
          </span>
        )}
      </p>
      <div>{children}</div>
    </div>
  );
}

/** The table, with one salt shaker that slides to whoever is holding it. */
function Stage({ saltAt, children }: { saltAt: string; children: React.ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const shaker = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    let active = true;
    const move = () => {
      if (!active) return;
      const place = stage.current?.querySelector<HTMLElement>(`[data-place="${saltAt}"]`);
      if (!place || !shaker.current) return;
      const sw = shaker.current.offsetWidth || 32;
      const sh = shaker.current.offsetHeight || 32;
      let x: number;
      let y: number;
      if (saltAt === "you" || saltAt === "kitchen") {
        if (place.offsetHeight > 160) {
          x = Math.round(place.offsetLeft + (place.offsetWidth - sw) / 2);
          y = Math.round(place.offsetTop + place.offsetHeight / 2 - sh - 34);
        } else {
          x = Math.round(place.offsetLeft + place.offsetWidth - sw - 10);
          y = Math.round(place.offsetTop + (place.offsetHeight - sh) / 2);
        }
      } else if (place.offsetHeight > 85) {
        x = Math.round(place.offsetLeft + place.offsetWidth - sw - 6);
        y = Math.round(place.offsetTop + 6);
      } else {
        x = Math.round(place.offsetLeft + place.offsetWidth - sw - 8);
        y = Math.round(place.offsetTop + (place.offsetHeight - sh) / 2);
      }
      shaker.current.style.translate = `${x}px ${y}px`;
    };
    move();
    void document.fonts?.ready.then(move);
    const observer = new ResizeObserver(move);
    if (stage.current) observer.observe(stage.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [saltAt]);

  return (
    <div className="stage" ref={stage}>
      {children}
      <span className="shaker" ref={shaker} role="img" aria-label={`The salt is with: ${nameOf(saltAt) || "the kitchen end"}`}>
        🧂
      </span>
    </div>
  );
}

/** Plays lines back in order, giving each spoken one time to be read. */
function usePaced(heard: Line[]) {
  const [count, setCount] = useState(0);
  const nextAt = useRef(0);

  useEffect(() => {
    const cancelledAt = heard.findIndex((line) => line.ending === "cancelled");
    if (cancelledAt !== -1 && count <= cancelledAt) {
      nextAt.current = 0;
      setCount(cancelledAt + 1);
      return;
    }
    if (count >= heard.length) return;
    const line = heard[count];
    const twinsAlreadySpoke = heard.slice(0, count).some((prev) => prev.who === "twins" && !prev.murmur);
    const delay = !line.murmur
      ? READING_MS
      : line.who === "twins"
        ? twinsAlreadySpoke
          ? 0
          : 700
        : 60;
    const timer = setTimeout(
      () => {
        nextAt.current = Date.now() + delay;
        setCount(count + 1);
      },
      Math.max(0, nextAt.current - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [count, heard]);

  return heard.slice(0, count);
}
