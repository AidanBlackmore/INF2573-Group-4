"use client";

// Trapped Below's practice round on the phone: right after the dive, before the crew file.
// The same idea as Marlowe Manor's (practice.tsx): first "Practice round" or "I know how to play",
// then one watch in a few glances, on mock screens that look like the real ones. Each step is a
// spotlight (Coach, shared with Marlowe) and one short line; you learn by doing (unscrew, cut, vote),
// and the steps you only need to see move on by themselves.
// Nothing here talks to the database: the choice is remembered per room in sessionStorage, and the
// crew file simply waits until the player is done (the orders go out once everyone has filed).

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { track } from "@/lib/analytics";
import type { View } from "@/lib/gathering/game";
import { SUB, WIRE_HEX, bg, type WireColour } from "@/lib/gathering/trapped";
import { Coach } from "./practice";

// ---------- remembered per room ----------
const key = (roomId: string) => `gathering:deep-practice:${roomId}`;

export function practiced(roomId: string): boolean {
  try {
    return sessionStorage.getItem(key(roomId)) !== null;
  } catch {
    return false;
  }
}

function remember(roomId: string, value: "played" | "done" | "skipped") {
  try {
    sessionStorage.setItem(key(roomId), value);
  } catch {
    // Private mode: the practice may be offered again after a refresh. Fine.
  }
}

// ---------- "Practice round" or "I know how to play" ----------

export function DeepWelcome({ view, onDone }: { view: View; onDone: () => void }) {
  const roomId = view.room.id;
  const [stage, setStage] = useState<"ask" | "practice">("ask");
  const finish = (choice: "played" | "done" | "skipped") => {
    remember(roomId, choice);
    onDone();
  };
  if (stage === "ask") {
    return (
      <div className="tbp-ask">
        <span className="lbl">Before the first watch</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="tbp-art" src={bg("engine")} alt="" />
        <h3 className="tb-h3">Practice round</h3>
        <p className="tb-fine">Learn how to play in one quick round: under a minute, only on your phone.</p>
        <div className="spacer" />
        <button
          className="p-btn"
          onClick={() => {
            track("trapped_practice_choice", { room_id: roomId, story: "station", played_before: false });
            setStage("practice");
          }}
        >
          Start practice
        </button>
        <button
          className="p-btn2"
          onClick={() => {
            track("trapped_practice_choice", { room_id: roomId, story: "station", played_before: true });
            finish("played");
          }}
        >
          I know how to play
        </button>
      </div>
    );
  }
  return (
    <Practice
      onEnd={(completed, step, seconds) => {
        track("trapped_practice_finished", { room_id: roomId, story: "station", completed, step, steps: BEATS.length, seconds });
        finish(completed ? "done" : "skipped");
      }}
    />
  );
}

// ---------- the practice round ----------

type Spot = "open" | "role" | "rooms" | "wires" | "fixed" | "board" | "vote";
type Screen = "orders" | "role" | "rooms" | "wires" | "fixed" | "board" | "vote" | "end";
// `say`: the one line. `hint`: a few words more, if needed. `act`: what the player must do to go on.
// `auto`: steps without an action move on by themselves after this long (or on a tap).
type Beat = { screen: Screen; spot?: Spot; say: string; hint?: string; act?: "open" | "ok" | "cut" | "vote"; auto?: number };

const BEATS: Beat[] = [
  { screen: "orders", spot: "open", say: "Open your sealed orders", act: "open" },
  { screen: "role", spot: "role", say: "You're crew", hint: "One of you is the saboteur.", auto: 2600 },
  { screen: "rooms", spot: "rooms", say: "Later: repairs with a partner", hint: "Each watch, you two fix one room.", act: "ok" },
  { screen: "wires", spot: "wires", say: "Try one: cut Ben's answer", hint: "Ask Ben. Mo's manual rules one out.", act: "cut" },
  { screen: "fixed", spot: "fixed", say: "Fixed: more air", hint: "Wrong cuts cost air. No air, you sink.", auto: 2600 },
  { screen: "board", spot: "board", say: "Clues go on the TV's board", hint: "Doesn't match the saboteur? Then it's not them.", act: "ok" },
  { screen: "vote", spot: "vote", say: "Who's the saboteur? Vote", act: "vote" },
  { screen: "end", say: "That's one watch", hint: "Repeat till the saboteur is caught." },
];

const TODO: Record<string, string> = { open: "Tap to unscrew", ok: "Tap Got it", cut: "Tap a wire", vote: "Pick one, then Vote" };

// The five repairs of the real game (app/play/[code]/trapped.tsx), one line each.
const REPAIRS = [
  { name: "Engine room", how: "Cut the wires tagged with their answers." },
  { name: "Oxygen bay", how: "Pick their real answer out of five." },
  { name: "Sonar", how: "Count the pulses: their 1 to 10." },
  { name: "Torpedo room", how: "Load each tube with the right answer." },
  { name: "Crew quarters", how: "Find their answer in the locker." },
];

// The practice wires: Ben's favourite snack. Ben says "something salty", Mo's manual rules out Chips.
const TAGS: { tag: string; colour: WireColour }[] = [
  { tag: "Chips", colour: "red" },
  { tag: "Mango", colour: "blue" },
  { tag: "Popcorn", colour: "yellow" },
  { tag: "Gummies", colour: "green" },
];
const RIGHT = "Popcorn";
const CREW = ["Ben", "Cleo", "Dev"];

function Practice({ onEnd }: { onEnd: (completed: boolean, step: number, seconds: number) => void }) {
  const [i, setI] = useState(0);
  const [miss, setMiss] = useState<string | null>(null);
  const [snip, setSnip] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const started = useRef(0);
  useEffect(() => {
    started.current = Date.now();
  }, []);
  const spots = useRef(new Map<Spot, HTMLElement>());
  const spot = useCallback(
    (k: Spot) => (el: HTMLElement | null) => {
      if (el) spots.current.set(k, el);
      else spots.current.delete(k);
    },
    [],
  );
  const find = useCallback((k: Spot) => spots.current.get(k) ?? null, []);

  const beat = BEATS[i];
  const seconds = () => Math.round((Date.now() - started.current) / 1000);
  const next = useCallback(() => setI((n) => Math.min(n + 1, BEATS.length - 1)), []);
  const did = (what: Beat["act"]) => {
    if (beat.act === what) next();
  };
  // Steps with nothing to do move on by themselves.
  useEffect(() => {
    if (!BEATS[i].auto) return;
    const id = setTimeout(next, BEATS[i].auto);
    return () => clearTimeout(id);
  }, [i, next]);

  let body: ReactNode;
  if (beat.screen === "orders") {
    body = (
      <>
        <div className="tb-job compact">
          <div className="top">
            <span className="lbl">Secret orders</span>
          </div>
          <h3>Tap the porthole. Keep your screen hidden.</h3>
        </div>
        <button
          ref={spot("open")}
          className={`tb-porthole${opening ? " opening" : ""}`}
          disabled={opening}
          onClick={() => {
            setOpening(true);
            setTimeout(() => did("open"), 700);
          }}
        >
          Unscrew
        </button>
      </>
    );
  } else if (beat.screen === "role") {
    body = (
      <div className="tbp-fill" onClick={next}>
        <div className="tb-job compact" ref={spot("role")}>
          <div className="top">
            <span className="lbl">You are crew</span>
          </div>
          <h3>Keep the {SUB} afloat.</h3>
          <ol>
            <li>
              <span>Fix what breaks.</span>
            </li>
            <li>
              <span>Each fix reveals a clue.</span>
            </li>
            <li>
              <span>Find the saboteur and vote them out.</span>
            </li>
          </ol>
        </div>
      </div>
    );
  } else if (beat.screen === "rooms") {
    body = (
      <div className="tb-card small tbp-rooms" ref={spot("rooms")}>
        <span className="lbl">Later in the game · with a partner</span>
        <h3>Repairs</h3>
        <ul className="tbp-list">
          {REPAIRS.map((r) => (
            <li key={r.name}>
              <b>{r.name}</b>
              <span>{r.how}</span>
            </li>
          ))}
        </ul>
        <button className="p-btn" onClick={() => did("ok")}>
          Got it
        </button>
      </div>
    );
  } else if (beat.screen === "wires") {
    body = (
      <div className="tbp-task" ref={spot("wires")}>
        <div className="tb-job compact">
          <div className="top">
            <span className="lbl">Engine room · with Mo</span>
          </div>
          <h3>Cut the wire tagged with Ben&apos;s favourite snack.</h3>
        </div>
        <p className="tb-ask tbp-clues">
          <span>
            Ben says: <b>“Something salty.”</b>
          </span>
          <span>
            Mo&apos;s manual: <b>not “Chips”</b>
          </span>
        </p>
        <div className="tb-wires tagged">
          {TAGS.map(({ tag, colour }) => (
            <button
              key={tag}
              className={`tb-wire ${colour}${snip === tag ? " cut" : ""}${miss === tag ? " tbp-missed" : ""}`}
              style={{ "--wc": WIRE_HEX[colour] } as CSSProperties}
              disabled={snip !== null}
              onClick={() => {
                if (tag !== RIGHT) {
                  setMiss(tag);
                  return;
                }
                setSnip(tag);
                setTimeout(() => did("cut"), 450);
              }}
            >
              <span>{snip === tag ? `${tag} · cut` : tag}</span>
            </button>
          ))}
        </div>
        {miss && (
          <p className="tb-fine">
            <b className="bad">Wrong wire: −0:10 air.</b> Salty, and not Chips.
          </p>
        )}
      </div>
    );
  } else if (beat.screen === "fixed") {
    body = (
      <div className="tbp-fill" onClick={next}>
        <div className="tb-card tbp-fixed" ref={spot("fixed")}>
          <span className="lbl">Engine room</span>
          <h3>Fixed!</h3>
          <div className="tbp-air">
            <span className="lbl">Air</span>
            <b>7:40</b>
            <span className="up">+ air</span>
          </div>
          <p>Ben&apos;s answers go on the evidence board.</p>
        </div>
      </div>
    );
  } else if (beat.screen === "board") {
    body = (
      <div className="tb-card small tbp-board tb-evidence" ref={spot("board")}>
        <span className="lbl">Evidence board · on the TV</span>
        <table>
          <thead>
            <tr>
              <th />
              <th>Snack</th>
              <th>Pet</th>
            </tr>
          </thead>
          <tbody>
            <tr className="sab">
              <th>Saboteur</th>
              <td>Popcorn</td>
              <td>?</td>
            </tr>
            <tr>
              <th>Ben</th>
              <td className="same">Popcorn</td>
              <td className="none">·</td>
            </tr>
            <tr className="out">
              <th>Cleo</th>
              <td className="diff">Mango</td>
              <td className="none">·</td>
            </tr>
            <tr>
              <th>Dev</th>
              <td className="none">·</td>
              <td>Cat</td>
            </tr>
          </tbody>
        </table>
        <p className="tb-fine">Cleo&apos;s snack doesn&apos;t match, so it&apos;s not Cleo.</p>
        <button className="p-btn" onClick={() => did("ok")}>
          Got it
        </button>
      </div>
    );
  } else if (beat.screen === "vote") {
    body = (
      <div className="tbp-task" ref={spot("vote")}>
        <h3 className="tb-h3">Who is the saboteur?</h3>
        <div className="tb-opts">
          {[...CREW, "Nobody yet"].map((n) => (
            <button key={n} className={`p-btn2${pick === n ? " on" : ""}`} aria-pressed={pick === n} onClick={() => setPick(n)}>
              {n}
            </button>
          ))}
        </div>
        <button className="p-btn" disabled={!pick} onClick={() => did("vote")}>
          Vote
        </button>
      </div>
    );
  } else {
    body = (
      <div className="tbp-end">
        <span className="lbl">Practice done</span>
        <h3 className="tb-h3">That&apos;s one watch</h3>
        <ul className="tbp-recap">
          <li>
            <b>Orders</b> on your phone
          </li>
          <li>
            <b>Repairs</b> with a partner
          </li>
          <li>
            <b>Clues</b> on the TV, <b>vote</b> on your phone
          </li>
        </ul>
        <p className="tb-fine">Next: four questions about you. Repairs depend on them.</p>
        <div className="spacer" />
        <button className="p-btn" onClick={() => onEnd(true, i + 1, seconds())}>
          Let&apos;s play
        </button>
      </div>
    );
  }

  return (
    <div className="tbp">
      <div className="tb-phead">
        <span>Practice</span>
        <span className="tbp-dots" aria-label={`Step ${i + 1} of ${BEATS.length}`}>
          {BEATS.map((_, k) => (
            <i key={k} className={k < i ? "past" : k === i ? "on" : ""} />
          ))}
        </span>
      </div>
      {body}
      {beat.screen !== "end" && (
        <Coach
          world="deep"
          target={beat.spot ?? null}
          find={find}
          beat={beat}
          todo={TODO[beat.act ?? ""] ?? null}
          step={i}
          onNext={next}
          onSkip={() => onEnd(false, i + 1, seconds())}
        />
      )}
    </div>
  );
}
