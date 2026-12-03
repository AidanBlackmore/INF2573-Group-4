"use client";

// Trapped Below on a phone. At any moment each player has one place to look: when the TV matters,
// the phone goes dark and points up; when the phone needs them, it chimes and lights up.

import { Fragment, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { secondsSince, track } from "@/lib/analytics";
import { buzz, deep, shake } from "@/lib/gathering/deep";
import { nameOf, playerOf, type View } from "@/lib/gathering/game";
import {
  BOLT_PLACES, ROOMS, LEAK_JOB, PIPE_TARGET, PLACE_BG, PLACE_NAME, SUB, WIRE_COLOURS, WIRE_HEX, bg, drillPairs, fmtAir, type Place,
} from "@/lib/gathering/trapped";
import { PipeTile, airNow, lowAir, phoneFocus } from "../../host/trapped";
import { SUB_BANK, RATINGS, label } from "@/lib/gathering/bank";
import { DeepWelcome, practiced } from "./trapped-practice";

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
  tb_talk: "Check the evidence board and talk it over.",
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
function Job({ title, steps, children, help, secret, label = "Your job", cur, open: always }: { title?: ReactNode; steps?: ReactNode[]; children?: ReactNode; help?: ReactNode; secret?: boolean; label?: string; cur?: number; open?: boolean }) {
  const [shown, setShown] = useState(false);
  const open = always || shown;
  const more = Boolean((steps && steps.length) || help);
  // In a staged job the line is the current step.
  const line = title ?? (cur !== undefined && steps ? steps[cur] : null);
  return (
    <div className={`tb-job compact${secret ? " sly" : ""}`}>
      <div className="top">
        <span className="lbl">{!title && cur !== undefined && steps ? `Step ${cur + 1} of ${steps.length}` : label}</span>
        {more && !always && (
          <button className="how" aria-expanded={open} onClick={() => setShown(!open)}>
            {open ? "Hide" : "How?"}
          </button>
        )}
      </div>
      {line && <h3>{line}</h3>}
      {title && cur !== undefined && steps && !open && (
        <p className="tb-now">
          <b>
            Step {cur + 1} of {steps.length}:
          </b>{" "}
          {steps[cur]}
        </p>
      )}
      {open && steps && (
        <ol className={cur !== undefined ? "staged" : ""}>
          {steps.map((x, i) => (
            <li key={i} className={cur === undefined ? "" : i < cur ? "done" : i === cur ? "cur" : ""}>
              <span>{x}</span>
            </li>
          ))}
        </ol>
      )}
      {open && help && <p className="tb-fine">{help}</p>}
      {children}
    </div>
  );
}

// A short note above the job: what you're allowed to do, said first so nobody hesitates.
function Ask({ children }: { children: ReactNode }) {
  return <p className="tb-ask">{children}</p>;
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
        <Job title="Dim the room, then dive." help="Big lights off, phone brightness down." />
        <div className="spacer" />
        <button className="p-btn" disabled={busy} onClick={() => void run("tb_dive")}>
          Lights are down. Dive.
        </button>
      </>
    );
  }

  if (phase === "tb_crew") return me.answered ? <LookUp text={LOOK.tb_crew} /> : <CrewStart ctx={ctx} />;
  if (phase === "tb_orders") return <Orders ctx={ctx} />;
  if (phase === "tb_watch") return <Watch ctx={ctx} focus={focus} now={now} />;
  if (phase === "tb_hands") return <Hands ctx={ctx} now={now} />;
  if (phase === "tb_vote" && !me.dead && !(tb.voted ?? []).includes(me.id)) return <Vote ctx={ctx} />;
  if (phase === "tb_talk") return <LookUp text={LOOK.tb_talk} />;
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
      <Fine>{sealed ? "Sealed. Nice work." : "Hold with everyone for 3 seconds. Someone let go? Try again."}</Fine>
      {!sealed && partners.length > 0 && (
        <Fine>
          Repair {partners.length > 1 ? "partners" : "partner"} later: <b>{partners.join(" & ")}</b>
        </Fine>
      )}
    </>
  );
}

// ---------- the crew file ----------

// New players get the practice round first (trapped-practice.tsx), once per room.
function CrewStart({ ctx }: { ctx: Ctx }) {
  const roomId = ctx.view.room.id;
  const [ready, setReady] = useState(() => practiced(roomId));
  if (!ready) return <DeepWelcome view={ctx.view} onDone={() => setReady(true)} />;
  return <CrewFile ctx={ctx} />;
}

function CrewFile({ ctx }: { ctx: Ctx }) {
  const { view, run, busy, error } = ctx;
  // This game's questions: four from the bank and a rating (tb_games.file_qs).
  const [steps, setSteps] = useState(() => view.tb?.file_qs ?? [...SUB_BANK.slice(0, 4), RATINGS[0]]);
  const [step, setStep] = useState(0);
  const [spins, setSpins] = useState(0);
  const [answers, setAnswers] = useState<string[]>(steps.map(() => ""));
  const [started] = useState(() => Date.now());
  const rating = step === steps.length - 1;
  const ok = answers[step].trim().length > 0;
  const set = (v: string) => setAnswers(answers.map((x, i) => (i === step ? v : x)));
  // Don't want to answer? Swap this question for another one (a rating stays a rating).
  const shuffle = () => {
    const pool = (rating ? RATINGS : SUB_BANK).filter((q) => !steps.includes(q));
    const next = pool[(spins * 5 + step * 3) % pool.length];
    setSpins(spins + 1);
    setSteps(steps.map((q, i) => (i === step ? next : q)));
    set("");
  };
  return (
    <>
      <Head left={`Crew file ${step + 1} of ${steps.length}`} />
      <Job label={rating ? "About you · 1 to 10" : "About you"} title={steps[step]} help="The whole crew answers the same questions. In repairs, your crewmates will need to pick your answers out of everyone's." />
      {rating ? (
        <div className="tb-nums ten">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => (
            <button key={k} className={answers[step] === String(k) ? "on" : ""} onClick={() => set(String(k))}>
              {k}
            </button>
          ))}
        </div>
      ) : (
        <textarea className="tb-text" rows={3} maxLength={60} value={answers[step]} onChange={(e) => set(e.target.value)} placeholder="Your answer, in a few words" />
      )}
      <button className="p-btn2 tb-shuffle" onClick={shuffle}>
        Shuffle question
      </button>
      <div className="spacer" />
      {!rating ? (
        <button className="p-btn" disabled={!ok} onClick={() => setStep(step + 1)}>
          Next
        </button>
      ) : (
        <button
          className="p-btn"
          disabled={!ok || busy}
          onClick={() =>
            void run("tb_crew_file", { p_qs: steps, p_answers: answers.map((x) => x.trim()) }).then((done) => {
              if (done) track("trapped_crew_file_submitted", { room_id: view.room.id, story: "station", shuffles: spins, seconds: secondsSince(started) });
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
      <Fine>{rating ? "1 = not at all, 10 = completely. Final once filed." : "Keep it short: a few words. Rather not answer? Shuffle it."}</Fine>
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
        <Job label="Secret orders" title="Tap the porthole. Keep your screen hidden." />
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
      </>
    );
  }
  return (
    <>
      <Head left="Sealed orders" />
      {role === "saboteur" ? (
        <Job label="You are the saboteur" title={`Sink the ${SUB}. Don't get caught.`} secret open steps={[
          <><b>Lie</b> when asked about your answers.</>,
          <><b>Slip:</b> fail repairs on purpose.</>,
          <><b>Loosen a bolt:</b> break a room next watch (−0:30).</>,
        ]}>
          <Fine>Act like crew. Each fix reveals one of your real answers.</Fine>
        </Job>
      ) : (
        <Job label="You are crew" title={`Keep the ${SUB} afloat.`} open steps={view.tb?.saboteur_mode ? ["Fix what breaks.", "Each fix reveals a clue.", "Find the saboteur and vote them out."] : ["Fix what breaks.", "Keep the air up for 4 watches."]} />
      )}
      <div className="spacer" />
      <button className="p-btn" disabled={busy} onClick={() => void run("tb_orders", { p_ready: true })}>
        Ready
      </button>
    </>
  );
}

// ---------- the watch: repairs ----------

function Watch({ ctx, focus, now }: { ctx: Ctx; focus: boolean; now: () => number }) {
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
      {rep.kind === "wires" ? (
        rep.is_lead ? <WirePanel ctx={ctx} /> : <WireManual ctx={ctx} />
      ) : rep.kind === "sonar" ? (
        rep.is_lead ? <SonarConsole ctx={ctx} now={now} /> : <SonarHeadset ctx={ctx} now={now} />
      ) : rep.kind === "torpedo" ? (
        rep.is_lead ? <TorpedoTubes ctx={ctx} /> : <TorpedoOrder ctx={ctx} />
      ) : rep.kind === "quarters" ? (
        rep.is_lead ? <QuartersLocker ctx={ctx} /> : <QuartersList ctx={ctx} />
      ) : rep.is_lead ? (
        <Operator ctx={ctx} />
      ) : (
        <Guide ctx={ctx} />
      )}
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

// Wires: two banks of wires, each tagged with the crew's answers to one question. Cut the tag that
// is the target's answer in each, then restart. The manual rules one tag out in each bank.
function WirePanel({ ctx }: { ctx: Ctx }) {
  const { view, run, busy, error } = ctx;
  const rep = view.tb!.mine!.repair!;
  const banks = rep.banks ?? [];
  const [cuts, setCuts] = useState<(string | null)[]>([null, null]);
  const [step, setStep] = useState(0);
  const [tries, setTries] = useState(rep.tries);
  const [snip, setSnip] = useState<string | null>(null);
  if (tries !== rep.tries) {
    // A wrong try: start again from the first bank.
    setTries(rep.tries);
    setStep(0);
    setCuts([null, null]);
  }
  const readers = rep.members.filter((m) => m !== rep.lead).map((m) => nameOf(view, m));
  const who = rep.target_name ?? "your crewmate";
  const action = ROOMS[rep.place]?.wires ?? "Restart";
  const steps = [...banks.map((bk) => <>Cut the wire tagged with {who}&apos;s answer: <b>{label(bk.q).toLowerCase()}</b>.</>), <>{action}.</>];
  const bank = banks[step];
  return (
    <>
      <Ask>
        Not sure? <b>Ask {who}.</b> They may lie if they&apos;re the saboteur.
      </Ask>
      <Job title={`Team up with ${readers.join(" & ")} and figure out ${who}'s answers.`} cur={step} steps={steps} help={`${readers.join(" & ")}'s manual rules one tag out in each bank. Get both right and ${who}'s answers go on the evidence board.`} />
      {step > 0 && (
        <div className="tb-picked">
          {cuts.slice(0, step).map((c, i) => (
            <span key={i}>
              Cut: <b>{c}</b>
            </span>
          ))}
        </div>
      )}
      {bank && (
        <>
          <span className="lbl">{bank.q}</span>
          <div className="tb-wires tagged">
            {(bank.tags ?? []).map((t, i) => (
              <button
                key={t}
                className={`tb-wire ${WIRE_COLOURS[i % 6]}${snip === t ? " cut" : ""}`}
                style={{ "--wc": WIRE_HEX[WIRE_COLOURS[i % 6]] } as CSSProperties}
                disabled={snip !== null}
                onClick={() => {
                  // One tap cuts it and moves on to the next bank.
                  setSnip(t);
                  setCuts(cuts.map((c, j) => (j === step ? t : c)));
                  setTimeout(() => {
                    setSnip(null);
                    setStep(step + 1);
                  }, 450);
                }}
              >
                <span>{snip === t ? `${t} · cut` : t}</span>
              </button>
            ))}
          </div>
          <span className="tb-tap">Tap a wire to cut it</span>
          {step > 0 && (
            <div className="tb-btnrow">
              <button className="p-btn2" onClick={() => setStep(step - 1)}>
                Back
              </button>
            </div>
          )}
        </>
      )}
      {!bank && (
        <div className="tb-btnrow">
          <button className="p-btn2" onClick={() => setStep(step - 1)}>
            Back
          </button>
          <button className="p-btn" disabled={busy} onClick={() => void run("tb_restart", { p_a: cuts[0], p_b: cuts[1] })}>
            {action}
          </button>
        </div>
      )}
      <Tries used={rep.tries} max={3} msg={rep.msg} cost="0:10" />
      {error && <div className="err">{error}</div>}
    </>
  );
}

// Wires: the manual knows whose wires they are, and rules one tag out in each bank.
function WireManual({ ctx }: { ctx: Ctx }) {
  const { view } = ctx;
  const rep = view.tb!.mine!.repair!;
  const who = rep.target_name ?? "?";
  const mine = who === nameOf(view, view.me);
  const whose = mine ? "your" : `${who}'s`;
  return (
    <>
      {mine ? (
        <Ask>
          <b>It&apos;s about you.</b> Give your own answers, or lie if you&apos;re the saboteur.
        </Ask>
      ) : (
        <Ask>
          Not sure? <b>Ask {who}.</b> They may lie if they&apos;re the saboteur.
        </Ask>
      )}
      <Job title={`Team up with ${rep.lead_name} and figure out ${whose} answers.`} help={`${rep.lead_name} has two banks of wires, each tagged with the crew's answers. Help pick ${whose} in each.`} />
      <div className="tb-card small">
        <span className="lbl">Manual · the wires belong to {mine ? "you" : who}</span>
        <dl className="tb-facts">
          {(rep.banks ?? []).map((bk, i) => (
            <Fragment key={bk.key}>
              <dt>{bk.q}</dt>
              <dd>Not “{rep.rule_out?.[i]}”</dd>
            </Fragment>
          ))}
        </dl>
      </div>
      <Tries used={rep.tries} max={3} msg={rep.msg} cost="0:10" />
    </>
  );
}

// Oxygen bay: the log can see the question and one answer that's wrong, but not the others.
function Guide({ ctx }: { ctx: Ctx }) {
  const rep = ctx.view.tb!.mine!.repair!;
  return (
    <>
      <Job title={`Team up with ${partnersOf(ctx)} and figure out ${rep.target_name}'s real answer.`} steps={[`Ask ${rep.lead_name} to read the answers out.`, ...(rep.struck ? ["Rule out the one below."] : []), `Agree which sounds like ${rep.target_name}.`]} />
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
      <Job title={`Team up with ${guides.join(" & ")} and figure out ${rep.target_name}'s real answer.`} steps={[<>Read the answers out to {guides.join(" & ")}.</>, guides.length > 1 ? "They each rule a different one out." : "They can rule one out.", "Only one is right."]} />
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

// ---------- sonar, torpedo room, crew quarters ----------
// Each room has its own repair, all about crewmates outside the pair.
const rx = (ctx: Ctx) => ctx.view.tb!.mine!.repair!;
const partnersOf = (ctx: Ctx) => {
  const r = ctx.view.tb!.mine!.repair!;
  return r.members.filter((m) => m !== ctx.view.me).map((m) => nameOf(ctx.view, m)).join(" & ");
};

// Sonar room: a contact's signal is a crewmate's 1-10 rating, played as pulses on both phones.
// Count them, then work out whose rating it is.
const PULSE_MS = 650;
function usePulses(rep: ReturnType<typeof rx>, now: () => number) {
  const [, tick] = useState(0);
  // Server time, so both phones count the same pulses at the same moment. A phone that only hears
  // about the signal late (a slow connection) plays it from the start, so nobody misses a pulse.
  const [seen, setSeen] = useState<{ ping: string; at: number } | null>(null);
  if (rep.ping_at && seen?.ping !== rep.ping_at) {
    const sent = new Date(rep.ping_at).getTime();
    const t = now();
    setSeen({ ping: rep.ping_at, at: t - sent < 300 ? sent : t });
  }
  const at = rep.ping_at && seen?.ping === rep.ping_at ? seen.at : null;
  const n = rep.pulses ?? 0;
  const elapsed = at ? now() - at : -1;
  const count = at === null ? 0 : Math.min(n, Math.floor(elapsed / PULSE_MS) + 1);
  const playing = at !== null && elapsed < n * PULSE_MS + 300;
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => tick((x) => x + 1), 60);
    return () => clearInterval(id);
  }, [playing]);
  const heard = useRef(0);
  useEffect(() => {
    heard.current = 0;
  }, [at]);
  useEffect(() => {
    if (at && count > heard.current) {
      heard.current = count;
      ping();
      buzz(30);
    }
  }, [count, at]);
  // The pulse that's lit right now (it fades before the next).
  const lit = playing && elapsed < n * PULSE_MS && elapsed % PULSE_MS < PULSE_MS * 0.6 ? count : 0;
  return { playing, started: at !== null, lit };
}
function ping() {
  try {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new C();
    for (const [delay, vol] of [[0, 0.3], [0.16, 0.08]] as const) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.setValueAtTime(1400, ac.currentTime + delay);
      o.frequency.exponentialRampToValueAtTime(900, ac.currentTime + delay + 0.3);
      g.gain.setValueAtTime(vol, ac.currentTime + delay);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + delay + 0.4);
      o.connect(g).connect(ac.destination);
      o.start(ac.currentTime + delay);
      o.stop(ac.currentTime + delay + 0.45);
    }
    setTimeout(() => void ac.close(), 700);
  } catch {
    // No sound: the screen still shows the pulses.
  }
}
function PulseScreen({ ctx, canPlay, now }: { ctx: Ctx; canPlay: boolean; now: () => number }) {
  const rep = rx(ctx);
  const p = usePulses(rep, now);
  return (
    <div className="tb-signalbox">
      <span className={`tb-sweep ping${p.lit ? " lit" : ""}`} aria-hidden="true">
        {p.lit > 0 && <i className="blip" key={p.lit} />}
      </span>
      <div className="tb-card tb-signal">
        <span className="lbl">Contact · a rating, 1 to 10</span>
        <p>{rep.rating_q}</p>
        <small>{p.playing ? "Count the pulses…" : p.started ? "Signal over. Replay it if you lost count." : "No signal yet."}</small>
      </div>
      {canPlay ? (
        <button className="p-btn" disabled={p.playing} onClick={() => void ctx.run("tb_ping")}>
          {p.playing ? "Playing…" : p.started ? "Play it again" : "Play the signal"}
        </button>
      ) : (
        !p.started && <Fine>{partnersOf(ctx)} plays the signal from the headset. You&apos;ll see the pulses here too.</Fine>
      )}
    </div>
  );
}
function SonarConsole({ ctx, now }: { ctx: Ctx; now: () => number }) {
  const { view, run, busy } = ctx;
  const rep = rx(ctx);
  return (
    <>
      <Job title={`Team up with ${partnersOf(ctx)} and figure out whose rating the pulses show.`} help="Count the pulses: that's one crewmate's answer, 1 to 10, to the question below. Pick whose it is." />
      <PulseScreen ctx={ctx} canPlay={false} now={now} />
      <div className="tb-opts">
        {(rep.opts ?? []).map((id, i) => (
          <button key={id} className={`p-btn2${rep.wrong.includes(i) ? " struck" : ""}`} disabled={busy || rep.wrong.includes(i)} onClick={() => void run("tb_sonar", { p_pick: i })}>
            {nameOf(view, id)}
          </button>
        ))}
      </div>
      <Tries used={rep.wrong.length} max={rep.max_wrong} msg={rep.msg} cost="0:15" />
    </>
  );
}
function SonarHeadset({ ctx, now }: { ctx: Ctx; now: () => number }) {
  const rep = rx(ctx);
  return (
    <>
      <Job title={`Team up with ${partnersOf(ctx)} and figure out whose rating the pulses show.`} help={`Play the signal and count the pulses together. ${partnersOf(ctx)} picks whose rating it is.`} />
      <PulseScreen ctx={ctx} canPlay now={now} />
      <Tries used={rep.wrong.length} max={rep.max_wrong} msg={rep.msg} cost="0:15" />
    </>
  );
}

// Torpedo room: two or three firing orders (crewmates' answers to one question), a tube named for
// each of those crewmates. Load each order in the right tube.
function TorpedoTubes({ ctx }: { ctx: Ctx }) {
  const { view, run, busy } = ctx;
  const rep = rx(ctx);
  const tubes = rep.opts ?? [];
  const [load, setLoad] = useState<(number | null)[]>(tubes.map(() => null));
  const [tries, setTries] = useState(rep.tries);
  if (tries !== rep.tries) {
    setTries(rep.tries);
    setLoad(tubes.map(() => null));
  }
  const used = new Set(load.filter((x): x is number => x !== null));
  const next = (t: number) => {
    // Tap a tube to cycle through the orders that aren't loaded elsewhere.
    const cur = load[t];
    const free = tubes.map((_, o) => o).filter((o) => !used.has(o) || o === cur);
    const i = cur === null ? 0 : free.indexOf(cur) + 1;
    setLoad(load.map((x, j) => (j === t ? (i < free.length ? free[i] : null) : x)));
  };
  return (
    <>
      <Job title={`Team up with ${partnersOf(ctx)} and figure out whose answer is on each firing order.`} help={`${partnersOf(ctx)} reads out orders 1 to ${tubes.length}: each is one of these crewmates' answers to “${rep.question}”. Tap a tube to load an order into it, then fire.`} />
      <div className="tb-tubes">
        {tubes.map((id, t) => (
          <button key={id} className={`tube${load[t] !== null ? " loaded" : ""}`} onClick={() => next(t)}>
            <i className="hatch" aria-hidden="true" />
            <span>
              {nameOf(view, id)}
              <small>{load[t] === null ? "Empty" : `Order ${load[t]! + 1}`}</small>
            </span>
          </button>
        ))}
      </div>
      <button className="p-btn" disabled={busy || load.some((x) => x === null)} onClick={() => void run("tb_fire", { p_load: load })}>
        Fire
      </button>
      <Tries used={rep.tries} max={3} msg={rep.msg} cost="0:10" />
    </>
  );
}
function TorpedoOrder({ ctx }: { ctx: Ctx }) {
  const rep = rx(ctx);
  return (
    <>
      <Job title={`Team up with ${partnersOf(ctx)} and figure out whose answer is on each firing order.`} help={`Each is one crewmate's answer. Read them out; ${partnersOf(ctx)} loads each into that crewmate's tube.`} />
      <div className="tb-card tb-orders">
        <span className="lbl">Firing orders · {rep.question}</span>
        {(rep.orders ?? []).map((o, i) => (
          <p key={o}>
            <b>{i + 1}.</b> “{o}”
          </p>
        ))}
      </div>
      <Tries used={rep.tries} max={3} msg={rep.msg} cost="0:10" />
    </>
  );
}

// Crew quarters: find a crewmate's answer in their locker. The packing list rules two out.
function QuartersLocker({ ctx }: { ctx: Ctx }) {
  const { run, busy } = ctx;
  const rep = rx(ctx);
  return (
    <>
      <Job title={`Team up with ${partnersOf(ctx)} and figure out ${rep.target_name}'s answer.`} help={`${partnersOf(ctx)}'s packing list rules two out.`} />
      <div className="tb-card small">
        <span className="lbl">The question</span>
        <p className="riddle">{rep.question}</p>
      </div>
      <span className="lbl">{rep.target_name}&apos;s locker · pack one</span>
      <div className="tb-opts">
        {(rep.items ?? []).map((it, i) => {
          const wrong = rep.wrong.includes(i);
          return (
            <button key={it} className={`p-btn2${wrong ? " struck" : ""}`} disabled={busy || wrong} onClick={() => void run("tb_pack", { p_item: i })}>
              {wrong ? <s>{it}</s> : it}
            </button>
          );
        })}
      </div>
      <Tries used={rep.wrong.length} max={2} msg={rep.msg} cost="0:15" />
    </>
  );
}
function QuartersList({ ctx }: { ctx: Ctx }) {
  const rep = rx(ctx);
  return (
    <>
      <Job title={`Team up with ${partnersOf(ctx)} and figure out ${rep.target_name}'s answer.`} help="These aren't it: one is another crewmate's answer, one nobody gave." />
      <div className="tb-card small">
        <span className="lbl">The question</span>
        <p className="riddle">{rep.question}</p>
      </div>
      <div className="tb-card small">
        <span className="lbl">Packing list · not these</span>
        {(rep.not ?? []).map((n) => (
          <p key={n}>
            <s>{n}</s>
          </p>
        ))}
      </div>
      <Tries used={rep.wrong.length} max={2} msg={rep.msg} cost="0:15" />
    </>
  );
}

// All hands: one of the saboteur's answers comes back scrambled on the TV. Unscramble it together.
function SabRiddle({ ctx }: { ctx: Ctx }) {
  const { view, run, busy } = ctx;
  const h = view.tb!.hands!;
  const mine = view.tb!.mine ?? { role: null, crew: null };
  const [word, setWord] = useState("");
  const left = view.players.length - h.answered.length;
  return (
    <>
      <Head left="All hands · saboteur's file" />
      <Job title="Team up with the crew and unscramble the saboteur's answer on the TV." help="It's the saboteur's answer to the question on the TV. Stuck? Reveal a letter with the button on the TV. Close spelling counts." />
      {mine.role === "saboteur" && <Fine>You&apos;re the saboteur: you can steer them wrong.</Fine>}
      {view.me === view.host_player && h.hints < h.max_hints && (
        <button className="p-btn2" disabled={busy} onClick={() => void run("tb_hint")}>
          Host: reveal a letter
        </button>
      )}
      {mine.sab_answer ? (
        <Fine>
          You said <b>“{mine.sab_answer}”</b>. Waiting for {left} more.
        </Fine>
      ) : (
        <>
          <input className="tb-text tb-word" value={word} maxLength={80} onChange={(e) => setWord(e.target.value)} placeholder="The answer" aria-label="The answer" />
          <button className="p-btn" disabled={busy || word.trim().length < 2} onClick={() => void run("tb_sabword", { p_word: word.trim() })}>
            Send
          </button>
        </>
      )}
    </>
  );
}

// ---------- all hands ----------

function Hands({ ctx, now }: { ctx: Ctx; now: () => number }) {
  const h = ctx.view.tb!.hands!;
  if (h.done) {
    const text =
      h.kind === "sabriddle"
        ? h.ok
          ? `It was “${h.word}”: the saboteur's answer. It's on the evidence board.`
          : "Not enough of you got it. No clue this time."
        : h.kind === "riddle"
        ? h.ok
          ? `It was ${nameOf(ctx.view, h.subject)}: cleared, not the saboteur.`
          : "No majority. Nobody is cleared."
        : h.ok
          ? "Done."
          : "Out of time.";
    return <LookUp text={text} />;
  }
  if (h.kind === "riddle") return <Riddle ctx={ctx} />;
  if (h.kind === "sabriddle") return <SabRiddle ctx={ctx} />;
  if (h.kind === "pipes") return <Pipes ctx={ctx} />;
  return <Leak ctx={ctx} now={now} />;
}

// Identity check: security cleared someone but only kept their crew file. Whose is it?
function Riddle({ ctx }: { ctx: Ctx }) {
  const { view, run, busy } = ctx;
  const h = view.tb!.hands!;
  const mine = view.tb!.mine?.guess ?? null;
  const isMe = Boolean(view.tb!.mine?.riddle_me);
  // Everyone guesses, the file's owner too (so nobody can spot them as the one who didn't).
  const left = view.players.length - h.guessed.length;
  return (
    <>
      <Head left="All hands · identity check" />
      {isMe ? (
        <Job title="It's your file. Keep a straight face, and vote too." help="Don't give it away: vote like everyone else, for anyone you like." />
      ) : (
        <Job title="Whose file is on the TV?" help="Don't ask: guess from what you know. Whoever wrote it isn't the saboteur; if most of you are right, they're cleared." />
      )}
      {(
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
      <Job title={<>Tell {who(see, 1)} how row {see + 1} looks. Turn row {turn + 1} as {who(turn, 0)} says.</>} help="Join the pipes on the TV from Sea in to Tank. Only the orange pipes matter." />
      <span className="lbl">Your map · row {see + 1}</span>
      <div className="tb-ptiles">
        {[0, 1, 2].map((c) => (
          <div key={c} className="ptile">
            <PipeTile i={see * 3 + c} rot={PIPE_TARGET[see * 3 + c]} map />
          </div>
        ))}
      </div>
      <span className="lbl">Your valves · row {turn + 1}</span>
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
      <Job title={info.title} />
      {job === "level" && sensor === "off" && (
        <button className="p-btn2" onClick={() => void askSensor()}>
          Use tilting
        </button>
      )}
      {sensor === "denied" && <Fine>No sensor here. Use the screen instead.</Fine>}
      {job === "pump" && (
        <button
          className="tb-pump"
          onPointerDown={(e) => {
            work.current += 1;
            // Restart the press on every tap, however fast.
            const el = e.currentTarget;
            el.classList.remove("stroke");
            void el.offsetWidth;
            el.classList.add("stroke");
          }}
        >
          Pump
        </button>
      )}
      {job === "hatch" && (
        <button
          className={`tb-hatchhold${hold ? " on" : ""}`}
          aria-label="Hold the hatch shut"
          onPointerDown={(e) => {
            e.preventDefault();
            setHold(true);
            holding.current = true;
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <i className="wheel" />
          <span>{hold ? "Holding…" : "Press and hold"}</span>
        </button>
      )}
      {job === "blow" && (
        <button
          className={`tb-hatchhold${hold || blowing ? " on" : ""}`}
          aria-label="Hold to clear the intake"
          onPointerDown={(e) => {
            e.preventDefault();
            setHold(true);
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <i className="wheel" />
          <span>{hold ? "Clearing…" : "Press and hold"}</span>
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
      {job === "level" && <Fine>{sensor === "on" ? info.how : info.fallback}</Fine>}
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
      <h3 className="tb-h3">Who is the saboteur?</h3>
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
