"use client";

// Trapped Below on a phone. At any moment each player has one place to look: when the TV matters,
// the phone goes dark and points up; when the phone needs them, it chimes and lights up.

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { secondsSince, track } from "@/lib/analytics";
import { buzz, deep, shake } from "@/lib/gathering/deep";
import { nameOf, playerOf, type View } from "@/lib/gathering/game";
import {
  BOLT_PLACES, CREW_FILE, ROOMS, DEEP_QUESTIONS, LEAK_JOB, PIPE_TARGET, PLACE_BG, PLACE_NAME, SUB, WIRE_COLOURS, WIRE_HEX, bg, drillPairs, fmtAir, type Place,
} from "@/lib/gathering/trapped";
import { PipeTile, airNow, lowAir, phoneFocus } from "../../host/trapped";

type Ctx = { view: View; run: (fn: string, args?: Record<string, unknown>) => Promise<boolean>; busy: boolean; error: string | null };

// The room this phone is in: its repair's room during a watch, otherwise the room the story is in.
export function phonePlace(view: View, id: string | null, now: number): Place {
  const tb = view.tb;
  const phase = view.room.phase;
  if (!tb) return "exterior";
  if (phase === "tb_end") return tb.outcome === "crew" ? "dawn" : "wreck";
  if (lowAir(view, now)) return "flooded";
  if (phase === "tb_watch") {
    const r = tb.repairs.find((x) => id && x.members.includes(id));
    return r ? (PLACE_BG[r.place] ?? "control") : "control";
  }
  if (phase === "tb_hands") return tb.hands?.kind === "riddle" ? "sonar" : tb.hands?.kind === "pipes" ? "pipewall" : "flooded";
  return ((
    { tb_brief: "control", tb_dive: "exterior", tb_crew: "quarters", tb_orders: "corridor", tb_talk: "galley", tb_vote: "galley", tb_verdict: "escape" } as Record<string, Place>
  )[phase] ?? "control");
}

const LOOK: Record<string, string> = {
  tb_brief: "The captain is explaining the game.",
  tb_dive: "Diving.",
  tb_crew: "Filed. Your secret orders come next.",
  tb_orders: "Waiting for the others to read theirs.",
  tb_watch: "Your repair is done.",
  tb_hands: "Done.",
  tb_talk: "Check the evidence board. Your own answers are below.",
  tb_vote: "Vote in.",
  tb_verdict: "See who's out.",
  tb_end: "How it ended:",
};

function LookUp({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="tb-lookup">
      <div className="tb-lookcard">
        <span className="chev">
          <i />
          <i />
          <i />
        </span>
        <b>
          <span className="tvicon" /> Eyes on the TV
        </b>
        <p>{text}</p>
      </div>
      {children}
    </div>
  );
}

function Head({ left, right = "Trapped Below" }: { left: string; right?: string }) {
  return (
    <div className="tb-phead">
      <span>{left}</span>
      <span>{right}</span>
    </div>
  );
}

// The building blocks of every task screen, in reading order: the job (one bold line, then at most a
// few numbered steps), who holds what, the controls, and small print last.
function Job({ title, steps, children, secret, label = "Your job" }: { title: ReactNode; steps?: ReactNode[]; children?: ReactNode; secret?: boolean; label?: string }) {
  return (
    <div className={`tb-job${secret ? " sly" : ""}`}>
      <span className="lbl">{label}</span>
      <h3>{title}</h3>
      {steps && (
        <ol>
          {steps.map((x, i) => (
            <li key={i}>
              <span>{x}</span>
            </li>
          ))}
        </ol>
      )}
      {children}
    </div>
  );
}

// Who holds which half of a repair.
function Roles({ you, other, theirs }: { you: string; other: string; theirs: string }) {
  return (
    <div className="tb-roles">
      <span>
        <small>You</small>
        {you}
      </span>
      <span>
        <small>{other}</small>
        {theirs}
      </span>
    </div>
  );
}

function Fine({ children }: { children: ReactNode }) {
  return <p className="tb-fine">{children}</p>;
}

// The phone's frame for Trapped Below: the room behind, the glow and chime when it's your move,
// a quiet room sound, and the rare buzz.
export function TrappedPhone({ ctx, now }: { ctx: Ctx; now: () => number }) {
  const { view } = ctx;
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);
  const me = view.me;
  const n = now();
  const place = phonePlace(view, me, n);
  const focus = me ? phoneFocus(view, me) : false;
  const low = lowAir(view, n);
  const screen = useRef<HTMLDivElement>(null);
  const [wake, setWake] = useState(0);

  // The room's sound, quietly, from the phone's own speaker.
  useEffect(() => {
    const d = deep();
    d.level = 0.35;
    d.setRoom(place);
  }, [place]);
  useEffect(() => () => deep().setRoom(null), []);

  // Your move: chime and glow when the phone starts needing you.
  const was = useRef<boolean | null>(null);
  const phaseKey = `${view.room.phase}:${view.room.round}:${view.tb?.stage}`;
  const lastKey = useRef("");
  useEffect(() => {
    const before = was.current;
    was.current = focus;
    const newScreen = lastKey.current !== phaseKey;
    lastKey.current = phaseKey;
    if (focus && (before === false || (before !== null && newScreen))) {
      deep().chime();
      setWake((w) => w + 1);
    }
  }, [focus, phaseKey]);

  // Vibration, kept rare: something breaks in your room, an emergency, the air dropping low.
  const lastBuzz = useRef("");
  useEffect(() => {
    const phase = view.room.phase;
    const key = `${phase}:${view.room.round}`;
    if (lastBuzz.current === key) return;
    const first = lastBuzz.current === "";
    lastBuzz.current = key;
    if (first) return;
    if ((phase === "tb_watch" && view.tb?.repairs.some((r) => me && r.members.includes(me))) || phase === "tb_hands") {
      buzz(150);
      shake(screen.current);
    }
  }, [view.room.phase, view.room.round, view.tb?.repairs, me]);
  const lowWas = useRef(false);
  const air = view.tb ? airNow(view, n) : null;
  const warned30 = useRef(false);
  useEffect(() => {
    if (low && !lowWas.current) buzz([60, 120, 90]);
    lowWas.current = low;
    if (air !== null && air <= 30 && air > 0 && view.tb?.air_running && !warned30.current) {
      warned30.current = true;
      buzz([60, 120, 90]);
    }
    if (air !== null && air > 30) warned30.current = false;
  }, [low, air, view.tb?.air_running]);

  // Voted out (a ghost): still repairs, can't vote. Said on every screen until the end.
  const ghost = Boolean(playerOf(view, me)?.dead) && view.room.phase !== "tb_end";

  return (
    <div
      ref={screen}
      className={`tb-phone${focus ? "" : " idle"}${low ? " alarm" : ""}`}
      style={{ "--room": `url(${bg(place)})` } as CSSProperties}
      data-place={place}
    >
      {focus && (
        <div className="tb-useph" key={wake}>
          <span className="phicon" />
          Your turn: use this phone
        </div>
      )}
      {ghost && (
        <p className="tb-ghost" role="status">
          <b>You&apos;re out.</b> You still do repairs, but you can&apos;t vote.
        </p>
      )}
      <PhoneBody ctx={ctx} now={now} focus={focus} />
    </div>
  );
}

function PhoneBody({ ctx, now, focus }: { ctx: Ctx; now: () => number; focus: boolean }) {
  const { view, run, busy } = ctx;
  const tb = view.tb!;
  const phase = view.room.phase;
  const me = playerOf(view, view.me);
  const host = view.me !== null && view.me === view.host_player;
  if (!me) return null;

  if (phase === "tb_brief") {
    if (tb.stage === "talk") {
      const skipped = tb.skip.includes(me.id);
      return (
        <LookUp text={LOOK.tb_brief}>
          {skipped ? (
            <>
              <Fine>
                {tb.skip.length} of {view.players.length} want to skip. Everyone has to tap.
              </Fine>
              <button className="p-btn2" disabled={busy} onClick={() => void run("tb_skip", { p_on: false })}>
                Keep listening
              </button>
            </>
          ) : (
            <button className="p-btn2" disabled={busy} onClick={() => void run("tb_skip", { p_on: true })}>
              Skip: we know how to play
            </button>
          )}
        </LookUp>
      );
    }
    return <HatchBolt ctx={ctx} />;
  }

  if (phase === "tb_dive") {
    if (tb.dive_at) {
      const t = Math.min(1, (now() - new Date(tb.dive_at).getTime()) / 6500);
      return (
        <div className="tb-dark">
          <span className="lbl">Depth</span>
          <b>{Math.round(412 * (1 - Math.pow(1 - Math.max(0, t), 2)))} m</b>
          <Fine>Keep your screen dim.</Fine>
        </div>
      );
    }
    if (!host) return <LookUp text={`Dim the room. ${nameOf(view, view.host_player)} starts the dive.`} />;
    return (
      <>
        <Head left="Dim the lights" />
        <Job title="Dim the room, then dive." steps={["Big lights off.", "Phone brightness down.", "Tap Dive."]} />
        <div className="spacer" />
        <button className="p-btn" disabled={busy} onClick={() => void run("tb_dive")}>
          Lights are down. Dive.
        </button>
      </>
    );
  }

  if (phase === "tb_crew") return me.answered ? <LookUp text={LOOK.tb_crew} /> : <CrewFile ctx={ctx} />;
  if (phase === "tb_orders") return <Orders ctx={ctx} />;
  if (phase === "tb_watch") return <Watch ctx={ctx} focus={focus} />;
  if (phase === "tb_hands") return <Hands ctx={ctx} now={now} />;
  if (phase === "tb_vote" && !me.dead && !(tb.voted ?? []).includes(me.id)) return <Vote ctx={ctx} />;
  if (phase === "tb_talk") {
    const f = tb.mine?.crew;
    return (
      <LookUp text={LOOK.tb_talk}>
        {f && (
          <div className="tb-card small">
            <span className="lbl">Your answers</span>
            <p>
              Colour <b>{f.colour}</b> · spice <b>{f.num}</b>/9
              <br />
              Would bring: <b>{f.bring}</b>
              <br />
              {f.q} <b>{f.a}</b>
            </p>
          </div>
        )}
      </LookUp>
    );
  }
  if (phase === "tb_end") {
    const won = tb.outcome === "crew";
    const mine = tb.mine?.role === "saboteur";
    return (
      <LookUp text={LOOK.tb_end}>
        <h3 className="tb-h3">{won ? (mine ? "They caught you." : "You made it.") : mine ? "You got away with it." : tb.saboteur_mode ? `It was ${nameOf(view, tb.saboteur)}.` : "The air ran out."}</h3>
      </LookUp>
    );
  }
  if (phase === "tb_vote" && me.dead) return <LookUp text="You're out, so you don't vote." />;
  return <LookUp text={LOOK[phase] ?? ""} />;
}

// ---------- seal the hatch ----------

function HatchBolt({ ctx }: { ctx: Ctx }) {
  const { view, run } = ctx;
  const tb = view.tb!;
  const me = view.me!;
  const sealed = tb.stage === "sealed";
  const held = tb.holds.includes(me);
  const [down, setDown] = useState(false);
  const send = useCallback((on: boolean) => void run("tb_hold", { p_on: on }), [run]);
  // Let go when the finger leaves the screen, or the phone locks.
  useEffect(() => {
    if (!down) return;
    const up = () => {
      setDown(false);
      send(false);
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    document.addEventListener("visibilitychange", up);
    return () => {
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      document.removeEventListener("visibilitychange", up);
    };
  }, [down, send]);
  const others = view.players.filter((p) => p.id !== me);
  const partners = (drillPairs(view.players).find((g) => g.includes(me)) ?? []).filter((id) => id !== me).map((id) => nameOf(view, id));
  return (
    <>
      <Head left="Seal the hatch" />
      {sealed ? (
        <Job label="Done" title="Sealed. Nice work." />
      ) : (
        <Job title="Hold the button, all at once." steps={["Count down together.", "Everyone holds for 3 seconds."]}>
          <Fine>Someone let go? Just try again.</Fine>
        </Job>
      )}
      <button
        className={`tb-boltbtn${down || held || sealed ? " on" : ""}`}
        style={{ "--pc": `var(--player-${playerOf(view, me)?.color ?? 1})` } as CSSProperties}
        disabled={sealed}
        onPointerDown={(e) => {
          e.preventDefault();
          setDown(true);
          send(true);
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span>{sealed ? "Sealed" : down ? "Holding" : "Hold"}</span>
      </button>
      <div className="tb-holders">
        {others.map((p) => (
          <span key={p.id} className={tb.holds.includes(p.id) ? "on" : ""}>
            {p.name}
          </span>
        ))}
      </div>
      {!sealed && partners.length > 0 && (
        <Fine>
          Your repair {partners.length > 1 ? "partners" : "partner"} later: <b>{partners.join(" & ")}</b>
        </Fine>
      )}
    </>
  );
}

// ---------- the crew file ----------

function CrewFile({ ctx }: { ctx: Ctx }) {
  const { view, run, busy, error } = ctx;
  const [step, setStep] = useState(0);
  const [colour, setColour] = useState<string | null>(null);
  const [num, setNum] = useState<number | null>(null);
  const [bring, setBring] = useState("");
  const [qi, setQi] = useState(() => Math.floor(Math.random() * DEEP_QUESTIONS.length));
  const [deepA, setDeepA] = useState("");
  // For analytics: question shuffles and time on the file (never the answers).
  const shuffles = useRef(0);
  const [started] = useState(() => Date.now());
  const steps = [
    {
      q: CREW_FILE[0].q,
      note: CREW_FILE[0].note,
      body: (
        <div className="tb-swatches">
          {WIRE_COLOURS.map((c) => (
            <button key={c} aria-label={c} className={`${c}${colour === c ? " on" : ""}`} style={{ "--wc": WIRE_HEX[c] } as CSSProperties} onClick={() => setColour(c)}>
              <span>{c}</span>
            </button>
          ))}
        </div>
      ),
      ok: Boolean(colour),
    },
    {
      q: CREW_FILE[1].q,
      note: CREW_FILE[1].note,
      body: (
        <div className="tb-nums">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => (
            <button key={k} className={num === k ? "on" : ""} onClick={() => setNum(k)}>
              {k}
            </button>
          ))}
        </div>
      ),
      ok: num !== null,
    },
    {
      q: CREW_FILE[2].q,
      note: CREW_FILE[2].note,
      body: <textarea className="tb-text" rows={2} maxLength={80} value={bring} onChange={(e) => setBring(e.target.value)} placeholder="One thing" />,
      ok: bring.trim().length > 0,
    },
    {
      q: DEEP_QUESTIONS[qi],
      note: CREW_FILE[3].note,
      body: (
        <>
          <textarea className="tb-text" rows={3} maxLength={120} value={deepA} onChange={(e) => setDeepA(e.target.value)} placeholder="Your answer" />
          <button className="p-btn2" onClick={() => { shuffles.current++; setQi((qi + 1) % DEEP_QUESTIONS.length); }}>
            Shuffle question
          </button>
        </>
      ),
      ok: deepA.trim().length > 0,
    },
  ];
  const s = steps[step];
  return (
    <>
      <Head left={`Crew file ${step + 1} of 4`} />
      <Job label="About you" title={s.q}>
        {s.note && <Fine>{s.note}</Fine>}
      </Job>
      {s.body}
      <div className="spacer" />
      {step < 3 ? (
        <button className="p-btn" disabled={!s.ok} onClick={() => setStep(step + 1)}>
          Next
        </button>
      ) : (
        <button
          className="p-btn"
          disabled={!s.ok || busy}
          onClick={() =>
            void run("tb_crew_file", { p_colour: colour, p_num: num, p_bring: bring.trim(), p_deep_q: DEEP_QUESTIONS[qi], p_deep_a: deepA.trim() }).then((ok) => {
              if (ok) track("trapped_crew_file_submitted", { room_id: view.room.id, story: "station", shuffles: shuffles.current, seconds: secondsSince(started) });
            })
          }
        >
          File it
        </button>
      )}
      {step > 0 && (
        <button className="p-btn2" onClick={() => setStep(step - 1)}>
          Back
        </button>
      )}
      <Fine>{step === 0 ? "Be honest: your crewmates will need these in repairs." : step === 3 ? "Final once filed." : ""}</Fine>
      {error && <div className="err">{error}</div>}
    </>
  );
}

// ---------- sealed orders ----------

function Orders({ ctx }: { ctx: Ctx }) {
  const { view, run, busy } = ctx;
  const me = playerOf(view, view.me)!;
  const role = view.tb?.mine?.role;
  const [opening, setOpening] = useState(false);
  if (me.ready) return <LookUp text={LOOK.tb_orders} />;
  if (!me.opened) {
    return (
      <>
        <Head left="Sealed orders" />
        <Job title="Tap the porthole to read your orders." />
        <button
          className={`tb-porthole${opening ? " opening" : ""}`}
          disabled={busy || opening}
          onClick={() => {
            setOpening(true);
            setTimeout(() => void run("tb_orders", { p_ready: false }), 700);
          }}
        >
          Unscrew
        </button>
        <Fine>Secret. Keep your screen hidden.</Fine>
      </>
    );
  }
  return (
    <>
      <Head left="Sealed orders" />
      {role === "saboteur" ? (
        <Job label="You are the saboteur" title={`Sink the ${SUB}. Don't get caught.`} secret steps={[
          <><b>Lie</b> when asked about your answers.</>,
          <><b>Slip:</b> fail repairs on purpose.</>,
          <><b>Loosen a bolt:</b> break a room next watch (−0:30).</>,
        ]}>
          <Fine>Act like crew. Each fix reveals one of your real answers.</Fine>
        </Job>
      ) : (
        <Job label="You are crew" title={`Keep the ${SUB} afloat.`} steps={view.tb?.saboteur_mode ? ["Fix what breaks.", "Each fix reveals a clue.", "Find the saboteur and vote them out."] : ["Fix what breaks.", "Keep the air up for 4 watches."]} />
      )}
      <div className="spacer" />
      <button className="p-btn" disabled={busy} onClick={() => void run("tb_orders", { p_ready: true })}>
        Ready
      </button>
    </>
  );
}

// ---------- the watch: repairs ----------

function Watch({ ctx, focus }: { ctx: Ctx; focus: boolean }) {
  const { view } = ctx;
  const mine = view.tb?.mine;
  const rep = mine?.repair;
  const bolt = mine?.can_bolt || mine?.bolt ? <BoltPanel ctx={ctx} /> : null;
  if (!rep || !focus) {
    const done = rep?.solved
      ? rep.result === "ok"
        ? `Fixed! ${rep.target_name ?? "Their"}'s answers are now on the evidence board.`
        : "Out of tries. The repair failed."
      : LOOK.tb_watch;
    return <LookUp text={done}>{bolt}</LookUp>;
  }
  return (
    <>
      <Head left={PLACE_NAME[rep.place] ?? rep.place} right={`Watch ${view.room.round}`} />
      {rep.kind === "wires" ? rep.is_lead ? <WirePanel ctx={ctx} /> : <WireManual ctx={ctx} /> : rep.is_lead ? <Operator ctx={ctx} /> : <Guide ctx={ctx} />}
      {bolt}
    </>
  );
}

// What happens if it goes wrong, the same words on both phones.
function Tries({ used, max, msg, cost }: { used: number; max: number; msg: string; cost: string }) {
  const left = Math.max(0, max - used);
  return (
    <p className="tb-fine">
      {msg && <b className="bad">{msg}. </b>}
      {left} {left === 1 ? "try" : "tries"} left · each miss −{cost}
    </p>
  );
}

// Wires: the panel holder has the wires and the keypad, but not whose they are.
function WirePanel({ ctx }: { ctx: Ctx }) {
  const { view, run, busy, error } = ctx;
  const rep = view.tb!.mine!.repair!;
  const [cut, setCut] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const readers = rep.members.filter((m) => m !== rep.lead).map((m) => nameOf(view, m));
  return (
    <>
      <Job
        title="Cut a wire. Type a code."
        steps={[
          <>Ask {readers.join(" & ")}: whose wires?</>,
          <>Cut that person&apos;s <b>favourite colour</b>.</>,
          <>Type their <b>spice level</b> (1–9).</>,
        ]}
      />
      <Roles you="Wires + keypad" other={readers.join(" & ")} theirs="Whose wires" />
      <span className="lbl">Wires · tap to cut</span>
      <div className="tb-wires">
        {WIRE_COLOURS.map((c) => (
          <button key={c} className={`tb-wire ${c}${cut === c ? " cut" : ""}`} style={{ "--wc": WIRE_HEX[c] } as CSSProperties} aria-label={`${c} wire`} aria-pressed={cut === c} onClick={() => setCut(cut === c ? null : c)}>
            <span>{cut === c ? `${c} · cut` : c}</span>
          </button>
        ))}
      </div>
      <span className="lbl">Code · their spice level</span>
      <div className="tb-lcd">{code || "_"}</div>
      <div className="tb-keys">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => (
          <button key={k} className={code === String(k) ? "on" : ""} aria-pressed={code === String(k)} onClick={() => setCode(String(k))}>
            {k}
          </button>
        ))}
        {/* Delete: clears the digit, so a wrong one can be taken back. */}
        <button className="del" aria-label="Delete digit" disabled={!code} onClick={() => setCode("")}>
          ⌫
        </button>
      </div>
      <button className="p-btn" disabled={busy || !cut || !code} onClick={() => void run("tb_restart", { p_cut: cut, p_code: code })}>
        {ROOMS[rep.place]?.wires ?? "Restart"}{cut ? ` · ${cut} wire, ${code || "?"}` : ""}
      </button>
      <Tries used={rep.tries} max={3} msg={rep.msg} cost="0:10" />
      {error && <div className="err">{error}</div>}
    </>
  );
}

// Wires: the manual knows whose wires they are, and has two hints from the crew file.
function WireManual({ ctx }: { ctx: Ctx }) {
  const { view } = ctx;
  const rep = view.tb!.mine!.repair!;
  const who = rep.target_name ?? "?";
  const mine = who === nameOf(view, view.me);
  const whose = mine ? "your" : `${who}'s`;
  return (
    <>
      <Job title={`Tell ${rep.lead_name} what to cut and type.`}>
        <dl className="tb-facts">
          <dt>Wires belong to</dt>
          <dd>{mine ? "You" : who}</dd>
          <dt>Cut</dt>
          <dd>{whose} favourite colour</dd>
          <dt>Code</dt>
          <dd>{whose} spice level (1–9)</dd>
          {rep.hint && (
            <>
              <dt>Clue</dt>
              <dd>
                Not {rep.hint.not.join(" or ")} · {rep.hint.parity} number
              </dd>
            </>
          )}
        </dl>
      </Job>
      <Roles you="Whose wires" other={rep.lead_name} theirs="Wires + keypad" />
      <Fine>{mine ? "It's you: give your own answers." : `Not sure? Ask ${who}. If they're the saboteur, they may lie.`}</Fine>
      <Tries used={rep.tries} max={3} msg={rep.msg} cost="0:10" />
    </>
  );
}

// Oxygen bay: the log can see the question and one answer that's wrong, but not the others.
function Guide({ ctx }: { ctx: Ctx }) {
  const rep = ctx.view.tb!.mine!.repair!;
  return (
    <>
      <Job title={`Help ${rep.lead_name} pick ${rep.target_name}'s answer.`} steps={[`Ask ${rep.lead_name} to read the answers out.`, ...(rep.struck ? ["Rule out the one below."] : []), `Agree which sounds like ${rep.target_name}.`]} />
      <Roles you="The question + a clue" other={rep.lead_name ?? ""} theirs="The answers" />
      <div className="tb-card small">
        <span className="lbl">The question</span>
        <p className="riddle">{rep.question}</p>
      </div>
      {rep.struck && (
        <div className="tb-card small">
          <span className="lbl">Rule out</span>
          <p>
            “{rep.struck.a}” <span className="tb-why">({rep.struck.owner ? `${rep.struck.owner}'s answer` : "nobody wrote it"})</span>
          </p>
        </div>
      )}
      <Tries used={rep.wrong.length} max={rep.max_wrong} msg={rep.msg} cost="0:15" />
    </>
  );
}

// Oxygen bay: the operator has the answers from the crew file, and presses the target's.
function Operator({ ctx }: { ctx: Ctx }) {
  const { view, run, busy } = ctx;
  const rep = view.tb!.mine!.repair!;
  const guides = rep.members.filter((m) => m !== rep.lead).map((m) => nameOf(view, m));
  return (
    <>
      <Job title={`Tap ${rep.target_name}'s real answer.`} steps={[<>Read the answers out to {guides.join(" & ")}.</>, "They can rule one out.", "Only one is right."]} />
      <Roles you="The answers" other={guides.join(" & ")} theirs="The question + a clue" />
      <div className="tb-card small">
        <span className="lbl">The question</span>
        <p className="riddle">{rep.question}</p>
      </div>
      <div className="tb-opts">
        {(rep.options ?? []).map((o, i) => {
          const wrong = rep.wrong.includes(i);
          return (
            <button key={i} className={`p-btn2${wrong ? " struck" : ""}`} disabled={busy || wrong} onClick={() => void run("tb_pick", { p_pick: i })}>
              {wrong ? <s>{o}</s> : o}
            </button>
          );
        })}
      </div>
      <Tries used={rep.wrong.length} max={rep.max_wrong} msg={rep.msg} cost="0:15" />
    </>
  );
}

function BoltPanel({ ctx }: { ctx: Ctx }) {
  const { view, run, busy } = ctx;
  const mine = view.tb?.mine;
  return (
    <Job label="Saboteur only · loosen a bolt" secret title={mine?.bolt ? `The ${PLACE_NAME[mine.bolt]?.toLowerCase() ?? mine.bolt} breaks next watch.` : "Pick a room to break next watch."}>
      {!mine?.bolt && (
        <div className="tb-opts row">
          {BOLT_PLACES.map((p) => (
            <button key={p} className="p-btn2" disabled={busy} onClick={() => void run("tb_bolt", { p_place: p })}>
              {(PLACE_NAME[p] ?? p).replace(" room", "").replace(" bay", "").replace(" tanks", "")}
            </button>
          ))}
        </div>
      )}
    </Job>
  );
}

// ---------- all hands ----------

function Hands({ ctx, now }: { ctx: Ctx; now: () => number }) {
  const h = ctx.view.tb!.hands!;
  if (h.done) {
    const text =
      h.kind === "riddle"
        ? h.ok
          ? `It was ${nameOf(ctx.view, h.subject)}: cleared, not the saboteur.`
          : "No majority. Nobody is cleared."
        : h.ok
          ? "Done."
          : "Out of time.";
    return <LookUp text={text} />;
  }
  if (h.kind === "riddle") return <Riddle ctx={ctx} />;
  if (h.kind === "pipes") return <Pipes ctx={ctx} />;
  return <Leak ctx={ctx} now={now} />;
}

// Identity check: security cleared someone but only kept their crew file. Whose is it?
function Riddle({ ctx }: { ctx: Ctx }) {
  const { view, run, busy } = ctx;
  const h = view.tb!.hands!;
  const mine = view.tb!.mine?.guess ?? null;
  const isMe = Boolean(view.tb!.mine?.riddle_me);
  // The file's owner doesn't guess, so everyone else has to.
  const left = view.players.length - 1 - h.guessed.length;
  return (
    <>
      <Head left="All hands · identity check" />
      {isMe ? (
        <Job title="This is your file. Keep a straight face." steps={["Don't give it away.", "You don't guess this time."]} />
      ) : (
        <Job title="Whose file is this?" steps={["Read it below.", "Don't ask: guess from what you know.", "Tap a name."]}>
          <Fine>Whoever wrote it is not the saboteur. If most of you are right, they&apos;re cleared.</Fine>
        </Job>
      )}
      <div className="tb-card small">
        <span className="lbl">Crew file · name hidden</span>
        {(h.riddle ?? []).map((l, i) => (
          <p key={i} className="riddle">
            {l}
          </p>
        ))}
      </div>
      {!isMe && (
        <>
          <div className="tb-opts">
            {view.players.map((p) => (
              <button key={p.id} className={`p-btn2${mine === p.id ? " on" : ""}`} disabled={busy} onClick={() => void run("tb_riddle", { p_target: p.id })}>
                {p.id === view.me ? `${p.name} (me)` : p.name}
              </button>
            ))}
          </div>
          {mine && (
            <Fine>
              You said {nameOf(view, mine)}. You can change it ({left} still to guess).
            </Fine>
          )}
        </>
      )}
    </>
  );
}

// Ballast: this phone shows one row of the route and turns the valves of another row on the TV.
function Pipes({ ctx }: { ctx: Ctx }) {
  const { view, run, busy } = ctx;
  const mine = view.tb!.mine!;
  const h = view.tb!.hands!;
  const see = mine.see ?? 0, turn = mine.turn ?? 1;
  const who = (row: number, k: 0 | 1) =>
    view.players.filter((p) => p.id !== view.me && h.roles[p.id]?.rows[k] === row).map((p) => p.name).join(" & ") || "nobody else";
  return (
    <>
      <Head left="All hands · ballast" />
      <Job title="Connect the pipes on the TV." steps={[<>Tell <b>{who(see, 1)}</b> how row {see + 1} should look.</>, <>Turn row {turn + 1} as <b>{who(turn, 0)}</b> says.</>]} />
      <span className="lbl">Your map · how row {see + 1} should look</span>
      <div className="tb-ptiles">
        {[0, 1, 2].map((c) => (
          <div key={c} className="ptile">
            <PipeTile i={see * 3 + c} rot={PIPE_TARGET[see * 3 + c]} map />
          </div>
        ))}
      </div>
      <Fine>Only the orange pipes matter.</Fine>
      <span className="lbl">Your valves · tap to turn row {turn + 1}</span>
      <div className="tb-ptiles">
        {[0, 1, 2].map((c) => {
          const i = turn * 3 + c;
          return (
            <button key={c} className="ptile" disabled={busy} aria-label={`Turn valve ${c + 1}`} onClick={() => void run("tb_rotate", { p_tile: i })}>
              <PipeTile i={i} rot={h.rot[i]} />
            </button>
          );
        })}
      </div>
      <Fine>Done when water flows from Sea in to Tank.</Fine>
    </>
  );
}

// The hull breach: shake (motion), blow (microphone), level (tilt) or hold. Each phone reports its
// work twice a second. Sensors need a tap to ask permission on iPhones; touch always works too.
function Leak({ ctx, now }: { ctx: Ctx; now: () => number }) {
  const { view } = ctx;
  const job = view.tb!.mine!.leak ?? "pump";
  const h = view.tb!.hands!;
  const info = LEAK_JOB[job];
  const work = useRef(0);
  const holding = useRef(false);
  const [sensor, setSensor] = useState<"off" | "on" | "denied">("off");
  const [hold, setHold] = useState(false);
  const [bubble, setBubble] = useState(50);
  const [blowing, setBlowing] = useState(false);
  const run = ctx.run;

  // Report twice a second while there's work to report (or the hatch changes), and every few
  // seconds anyway, so every screen doesn't reload more than it needs to.
  useEffect(() => {
    let sentHold = false, quiet = 0;
    const t = setInterval(() => {
      const w = work.current;
      if (w === 0 && holding.current === sentHold && ++quiet < 6) return;
      quiet = 0;
      work.current = 0;
      sentHold = holding.current;
      void run("tb_leak", { p_work: w, p_holding: holding.current });
    }, 500);
    return () => clearInterval(t);
  }, [run]);

  // Sensors.
  useEffect(() => {
    if (sensor !== "on") return;
    let last = 0;
    let stream: MediaStream | null = null;
    let raf = 0;
    const offs: (() => void)[] = [];
    if (job === "pump") {
      const onMove = (e: DeviceMotionEvent) => {
        const a = e.accelerationIncludingGravity;
        if (!a) return;
        const m = Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0);
        if (Math.abs(m - last) > 12) work.current += 0.5;
        last = m;
      };
      addEventListener("devicemotion", onMove);
      offs.push(() => removeEventListener("devicemotion", onMove));
    } else if (job === "level") {
      let prev = performance.now();
      const onTilt = (e: DeviceOrientationEvent) => {
        const b = e.beta ?? 0, g = e.gamma ?? 0;
        setBubble(Math.max(0, Math.min(100, 50 + g * 2)));
        const t = performance.now();
        if (Math.abs(b) < 12 && Math.abs(g) < 12) work.current += Math.min(0.5, (t - prev) / 1000);
        prev = t;
      };
      addEventListener("deviceorientation", onTilt);
      offs.push(() => removeEventListener("deviceorientation", onTilt));
    } else if (job === "blow") {
      void navigator.mediaDevices
        ?.getUserMedia({ audio: true })
        .then((s) => {
          stream = s;
          const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const c = new C();
          const an = c.createAnalyser();
          c.createMediaStreamSource(s).connect(an);
          const d = new Float32Array(an.fftSize);
          let prev = performance.now();
          const step = () => {
            an.getFloatTimeDomainData(d);
            const rms = Math.sqrt(d.reduce((x, v) => x + v * v, 0) / d.length);
            const t = performance.now();
            const on = rms > 0.08;
            setBlowing(on);
            if (on) work.current += (t - prev) / 1000;
            prev = t;
            raf = requestAnimationFrame(step);
          };
          step();
          offs.push(() => void c.close());
        })
        .catch(() => setSensor("denied"));
    }
    return () => {
      offs.forEach((f) => f());
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [sensor, job]);

  // Touch: tapping pumps, pressing blows or holds the hatch, the slider levels.
  useEffect(() => {
    if (!hold) return;
    let prev = performance.now();
    const t = setInterval(() => {
      const n = performance.now();
      if (job === "blow") work.current += (n - prev) / 1000;
      prev = n;
    }, 100);
    const up = () => {
      setHold(false);
      holding.current = false;
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    return () => {
      clearInterval(t);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
  }, [hold, job]);
  useEffect(() => {
    if (job !== "level" || sensor === "on") return;
    let prev = performance.now();
    const t = setInterval(() => {
      const n = performance.now();
      if (Math.abs(bubble - 50) < 12) work.current += (n - prev) / 1000;
      prev = n;
    }, 200);
    return () => clearInterval(t);
  }, [bubble, job, sensor]);

  const askSensor = async () => {
    try {
      const M = (job === "level" ? window.DeviceOrientationEvent : window.DeviceMotionEvent) as unknown as { requestPermission?: () => Promise<string> };
      if (job !== "blow" && M?.requestPermission) {
        const r = await M.requestPermission();
        if (r !== "granted") return setSensor("denied");
      }
      setSensor("on");
    } catch {
      setSensor("denied");
    }
  };
  const water = Math.min(100, h.water + Math.max(0, (now() - Math.max(new Date(h.leak_at).getTime(), new Date(view.server_now).getTime())) / 1000) * h.rate);

  return (
    <>
      <Head left="Hull breach" right={`Water ${Math.round(water)}%`} />
      <Job title={info.title}>
        <Fine>Everyone has a different job. Get the water to 0% before 100%.</Fine>
      </Job>
      {job !== "hatch" && sensor === "off" && (
        <button className="p-btn2" onClick={() => void askSensor()}>
          {job === "blow" ? "Use the microphone" : job === "pump" ? "Use shaking" : "Use tilting"}
        </button>
      )}
      {sensor === "denied" && <Fine>No sensor here. Use the screen instead.</Fine>}
      {job === "pump" && (
        <button className="tb-pump" onPointerDown={() => (work.current += 1)}>
          Pump
        </button>
      )}
      {(job === "blow" || job === "hatch") && (
        <button
          className={`tb-press${hold || blowing ? " on" : ""}`}
          onPointerDown={(e) => {
            e.preventDefault();
            setHold(true);
            if (job === "hatch") holding.current = true;
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {job === "hatch" ? (hold ? "Holding…" : "Press and hold") : hold || blowing ? "Clearing…" : "Hold to blow"}
        </button>
      )}
      {job === "level" && (
        <>
          <div className={`tb-level-bar${Math.abs(bubble - 50) < 12 ? " ok" : ""}`}>
            <i style={{ left: `${bubble}%` }} />
            <span />
          </div>
          {sensor !== "on" && <input type="range" min={0} max={100} value={bubble} onChange={(e) => setBubble(+e.target.value)} aria-label="Level" />}
        </>
      )}
      <Fine>{sensor === "on" ? info.how : info.fallback}</Fine>
      <AirLine view={view} now={now} />
    </>
  );
}

function AirLine({ view, now }: { view: View; now: () => number }) {
  return <Fine>Air {fmtAir(airNow(view, now()))}</Fine>;
}

// ---------- the vote ----------

function Vote({ ctx }: { ctx: Ctx }) {
  const { view, run, busy } = ctx;
  const [pick, setPick] = useState<string | null>(null);
  const others = view.players.filter((p) => p.id !== view.me && !p.dead);
  return (
    <>
      <Head left="Vote" />
      <Job title="Who is the saboteur?" steps={["Most votes is out.", "A tie: nobody is out.", "Wrong person: −1:00 of air."]} />
      <div className="tb-opts">
        {others.map((p) => (
          <button key={p.id} className={`p-btn2${pick === p.id ? " on" : ""}`} onClick={() => setPick(p.id)}>
            {p.name}
          </button>
        ))}
        <button className={`p-btn2${pick === "skip" ? " on" : ""}`} onClick={() => setPick("skip")}>
          Nobody yet
        </button>
      </div>
      <div className="spacer" />
      <button className="p-btn" disabled={!pick || busy} onClick={() => void run("tb_vote", { p_target: pick })}>
        Vote
      </button>
      {view.tb?.mine?.role === "saboteur" && <Fine>Steer the vote. A tie saves you.</Fine>}
    </>
  );
}
