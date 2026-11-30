"use client";

// Trapped Below's "How to play" on the TV: one short scene per card of the captain's briefing, built
// from the game's own pieces (the dive, the air clock, the blueprint and the repair phones, the pipes,
// the sealed orders, the evidence board and the vote). Each scene plays out in time with the captain,
// driven by `t` (seconds into the card), so a reload mid-card picks up where it was. Names are the
// real crew's, but the answers are made up: the stage says "Example".

import { type CSSProperties, type ReactNode } from "react";
import { playerOf, type TbRepair, type View } from "@/lib/gathering/game";
import { PIPE_TARGET, SUB, WIRE_COLOURS, WIRE_HEX, bg, drillPairs, facePic, fmtAir } from "@/lib/gathering/trapped";
import { colorOf } from "../_ui/bits";
import { sound } from "@/lib/gathering/sound";
import { Blueprint, Crew, PipeTile } from "./trapped";

type SceneProps = { view: View; t: number };

const first = (name: string | null | undefined) => name ?? "Someone";

// A phone drawn on the TV, showing a screen from the game.
function Phone({ view, who, head, children, on, className = "", label }: { view: View; who?: string; head: string; children: ReactNode; on?: boolean; className?: string; label?: string }) {
  const p = who ? playerOf(view, who) : undefined;
  return (
    <div className={`tb-mph${on ? " on" : ""} ${className}`} style={(who ? { "--pc": colorOf(view, who) } : {}) as CSSProperties}>
      <div className="scr">
        <div className="hd">{head}</div>
        {children}
      </div>
      <span className="own">
        {p && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={facePic(p)} alt="" />
        )}
        {label ?? `${first(p?.name)}'s phone`}
      </span>
    </div>
  );
}

function Say({ side, children }: { side: "l" | "r"; children: ReactNode }) {
  return <p className={`tb-say ${side}`}>{children}</p>;
}

// 1. Welcome aboard: the Meridian dives, with the crew aboard.
function Dive({ view, t }: SceneProps) {
  const depth = Math.round(Math.min(1, Math.max(0, (t - 2.6) / 2.4)) ** 0.6 * 412);
  return (
    <div className="tb-scene dive">
      <div className="bgimg" style={{ backgroundImage: `url(${bg("exterior")})` }} />
      <div className="readout">
        <span className="lbl">Depth</span>
        <b>{depth} m</b>
        <span className="tb-gauge">
          <i style={{ width: `${(depth / 412) * 100}%` }} />
        </span>
      </div>
      <div className="aboard">
        <span className="lbl">Aboard the {SUB}</span>
        <div className={`row${t >= 1.3 ? " in" : ""}`}>
          {view.players.map((p) => (
            <Crew key={p.id} view={view} player={p} size="sm" />
          ))}
          {t >= 5.8 && <i className="scan" />}
        </div>
        <span className={`doubt${t >= 5.8 ? " in" : ""}`}>Not everyone wants to come back up.</span>
      </div>
    </div>
  );
}

// 2. Air: the clock from the top of the TV, running down, topped up by a fix, docked for a mistake.
function Air({ t }: SceneProps) {
  const fix = t >= 2.1;
  const wrong = t >= 3.95;
  const air = Math.max(0, Math.round(480 - t) + (fix ? 120 : 0) - (wrong ? 10 : 0));
  return (
    <div className="tb-scene air">
      <div className="tb-air big">
        <span className="lbl">Air</span>
        <b>{fmtAir(air)}</b>
        <span className="tb-tank" aria-hidden="true">
          <span className="glass">
            <i style={{ width: `${100 - Math.min(100, (air / 600) * 100)}%` }} />
          </span>
        </span>
      </div>
      <div className="chips">
        <span className={`chip good${fix ? " in" : ""}`}>Repair fixed · +2:00</span>
        <span className={`chip bad${wrong ? " in" : ""}`}>Wrong try · −0:10</span>
      </div>
      <p className="cap">Always ticking, top of the TV. At 0:00 the sub is lost.</p>
    </div>
  );
}

// 3. Repairs in pairs: the blueprint names who goes where, then the two phones of one pair.
function Pairs({ view, t: secs }: SceneProps) {
  const t = secs;
  const groups = drillPairs(view.players);
  const a = groups[0] ?? [];
  const b = groups[1];
  const lead = a[0];
  const man = a[1] ?? a[0];
  const target = view.players.find((p) => !a.includes(p.id)) ?? playerOf(view, man);
  const who = first(target?.name);
  const fixed = t >= 11.7;
  const rep = (idx: number, members: string[], place: string, solved: boolean): TbRepair => ({
    idx, kind: idx ? "guide" : "wires", members, lead: members[0], place, solved, result: solved ? "ok" : null, tries: 0, solved_at: null, target: null,
  });
  const bp: View = { ...view, tb: { ...view.tb!, repairs: t < 4.3 ? [] : [rep(0, a, "engine", fixed), ...(b ? [rep(1, b, "oxygen", false)] : [])] } };
  // The wires are tagged with the crew's café orders; then a second bank, their fears.
  const TAGS = ["Iced americano", "Chai latte", "Double espresso", "Oat flat white"];
  const cut = t >= 10.9 ? 1 : -1;
  const second = t >= 11.2;
  const step = t < 5.4 ? -1 : t < 7.05 ? 0 : t < 9.16 ? 1 : fixed ? 3 : 2;
  const leadName = first(playerOf(view, lead)?.name);
  return (
    <div className="tb-scene pairs">
      <div className={`bp${step <= 0 ? " big" : ""}`}>
        <Blueprint view={bp} />
      </div>
      <ol className="beats">
        {["Find your name on the TV", "Look at your phone", "Talk: you each have half", "Fixed: +2:00"].map((s, i) => (
          <li key={s} className={i === step ? "cur" : i < step ? "done" : ""}>
            {s}
          </li>
        ))}
      </ol>
      <div className={`duo${step >= 1 ? " in" : ""}`}>
        <Phone view={view} who={lead} head="Engine room · panel" on={step === 1 || step === 2}>
          <div className="wires tags">
            {TAGS.map((tg, k) => (
              <i key={tg} className={cut === k ? "cut" : ""} style={{ "--wc": WIRE_HEX[WIRE_COLOURS[k]] } as CSSProperties}>
                <span>{tg}</span>
              </i>
            ))}
          </div>
          <div className="lcd small">{second ? "Fear: Deep water ✓" : "Café order"}</div>
          <span className={`pbtn${t >= 11.4 ? " press" : ""}${fixed ? " ok" : ""}`}>{fixed ? "Fixed ✓" : "Restart engine"}</span>
        </Phone>
        <div className="talk">
          {t >= 9.2 && t < 10.3 && <Say side="l">I&apos;ve got the wires.</Say>}
          {t >= 9.5 && t < 10.3 && <Say side="r">I&apos;ve got the hints.</Say>}
          {t >= 10.3 && !fixed && <Say side="l">{who}&apos;s café order?</Say>}
          {t >= 10.6 && !fixed && <Say side="r">Chai latte. Fear: deep water.</Say>}
          {fixed && <span className="chip good in">+2:00 air</span>}
        </div>
        <Phone view={view} who={man} head="Engine room · manual" on={step === 1 || step === 2}>
          <div className="card">
            <span className="lbl">Repair manual</span>
            <p>
              Wires belong to <b>{who}</b>.
            </p>
            <p>Cut: {who}&apos;s café order.</p>
            <p>Then: {who}&apos;s irrational fear.</p>
          </div>
          <p className="small">You can&apos;t see the panel. Tell {leadName}.</p>
        </Phone>
      </div>
    </div>
  );
}

// 4. All hands: the ballast pipes, turned row by row from everyone's phone, until the water runs.
const SCRAMBLE = [1, 2, 0, 3, 1, 0, 2, 1, 3];
const CLICKS = SCRAMBLE.flatMap((n, i) => Array.from({ length: n }, () => i));
function Hands({ view, t }: SceneProps) {
  const at = (j: number) => 4.3 + j * 0.2;
  const done = CLICKS.filter((_, j) => t >= at(j));
  const wet = t >= at(CLICKS.length) + 0.3;
  const last = CLICKS.findLast((_, j) => t >= at(j) && t < at(j) + 0.3);
  const working = t >= 4.3 && !wet;
  const rowOf = (i: number) => Math.floor(i / 3);
  const players = view.players;
  return (
    <div className="tb-scene hands">
      <div className="kinds">
        <span className="chip">Identity check</span>
        <span className={`chip${t >= 3.4 ? " cur" : ""}`}>Ballast pipes</span>
        <span className="chip">Hull breach</span>
      </div>
      <div className="tb-pipes">
        <span className="io">Sea in</span>
        <div className="grid">
          {PIPE_TARGET.map((tg, i) => {
            const turns = done.filter((x) => x === i).length;
            return (
              <div key={i} className="spin" style={{ transform: `rotate(${turns * 90}deg)` }}>
                <PipeTile i={i} rot={(tg - SCRAMBLE[i] + 4) % 4} wet={wet} />
              </div>
            );
          })}
        </div>
        <div className="tb-rowtags">
          {[0, 1, 2].map((row) => {
            const names = players.filter((_, k) => k % 3 === row).map((p) => p.name);
            const busy = last !== undefined && rowOf(last) === row && !wet;
            return (
              <div key={row} className={`tb-rowtag${busy ? " busy" : ""}`}>
                <span className="phicon" />
                <span>
                  Row {row + 1}: <b>{names.join(" & ") || "—"}</b>
                </span>
              </div>
            );
          })}
        </div>
        <span className="io">Tank</span>
      </div>
      <div className="every">
        {players.map((p) => (
          <span key={p.id} className={`ph${working ? " busy" : ""}`} style={{ "--pc": colorOf(view, p.id) } as CSSProperties}>
            <span className="phicon" />
            {p.name}
          </span>
        ))}
      </div>
      <p className={`tb-banner good${wet ? " in" : ""}`}>Ballast blown. Rising. +1:00</p>
    </div>
  );
}

// 5. The saboteur: sealed orders on everyone's phone. Most say crew, one says saboteur.
function Saboteur({ view, t }: SceneProps) {
  const open = t >= 9.7;
  const tools: [string, string][] = [
    ["Lie", "about their answers"],
    ["Slip", "cut the wrong wire on purpose"],
    ["Loosen a bolt", "something breaks next watch: −0:30"],
  ];
  return (
    <div className="tb-scene sab">
      <div className="tb-sab">
        {view.players.slice(0, 6).map((p) => (
          <Crew key={p.id} view={view} player={p} size="sm" />
        ))}
        <i className="scan" />
      </div>
      <div className="orders">
        <div className="col">
          <Phone view={view} head="Sealed orders" label="Most phones">
            {open ? (
              <div className="card pop">
                <span className="lbl">Crew</span>
                <h4>Keep the {SUB} afloat.</h4>
                <p>Fix what breaks. Find the saboteur.</p>
              </div>
            ) : (
              <span className="port">Unscrew</span>
            )}
          </Phone>
        </div>
        <div className="col">
          <Phone view={view} head="Sealed orders" label="One phone, in secret" className="sly">
            {open ? (
              <div className="card pop sabcard">
                <span className="lbl">Saboteur</span>
                <h4>Sink the {SUB}.</h4>
                <p>Nobody else knows. Act like crew.</p>
              </div>
            ) : (
              <span className="port">Unscrew</span>
            )}
          </Phone>
        </div>
        <ul className="tools">
          <li className="lbl">What the saboteur can do</li>
          {tools.map(([k, v], i) => (
            <li key={k} className={t >= [4.6, 5.28, 6.45][i] ? "in" : ""}>
              <b>{k}</b> {v}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// 6. Meet, then vote: clues land on the evidence board, everyone votes on their phone, the tally.
function Vote({ view, t: secs }: SceneProps) {
  const t = secs;
  const players = view.players.slice(0, 5);
  const colours = ["Oat flat white", "Caramel macchiato", "Chai latte", "Caramel macchiato", "Iced tea"];
  const suspect = players[1] ?? players[0];
  const voter = players[0];
  const clue = t >= 1.88;
  const tally = t >= 9.93;
  const votes = players.map((p, i) => (p.id === suspect?.id ? players.length - 2 : i === 2 ? 1 : 0));
  return (
    <div className="tb-scene vote">
      <div className="left">
        {tally ? (
          <div className="tally pop">
            <span className="lbl">The vote</span>
            <div className="tb-tally">
              {players.map((p, i) => (
                <span key={p.id} className="t">
                  <Crew view={view} player={p} size="sm" />
                  <b>{votes[i]}</b>
                </span>
              ))}
            </div>
            <p className="tb-banner in">{first(suspect?.name)} goes in the airlock.</p>
            <p className={`cap${t >= 12.1 ? "" : " hide"}`}>Get it wrong: −1:00 of air, and the game goes on.</p>
          </div>
        ) : (
          <div className="tb-panel tb-evidence">
            <span className="lbl">Evidence board</span>
            <table>
              <thead>
                <tr>
                  <th />
                  {["Café order", "Irrational fear"].map((f) => (
                    <th key={f}>{f}</th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                <tr className="sab">
                  <th>Saboteur</th>
                  <td className={clue ? "pop" : ""}>{clue ? "Caramel macchiato" : "?"}</td>
                  <td>?</td>
                  <td>
                    <small>clues</small>
                  </td>
                </tr>
                {players.map((p, i) => {
                  const shown = t >= 4.5 + i * 0.3;
                  const diff = colours[i] !== "Caramel macchiato" && t >= 6.2;
                  return (
                    <tr key={p.id} className={shown && diff ? "out" : ""}>
                      <th>{p.name}</th>
                      <td className={!shown ? "none" : diff ? "diff" : "same"}>{shown ? colours[i] : "·"}</td>
                      <td className="none">·</td>
                      <td>
                        <small>{shown && diff ? "Ruled out" : ""}</small>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className={`right${t >= 7.76 ? " in" : ""}`}>
        {voter && (
          <Phone view={view} who={voter.id} head="Vote" on={t >= 7.76 && t < 9.93}>
            <p className="q">Who goes in the airlock?</p>
            <div className="opts">
              {players
                .filter((p) => p.id !== voter.id)
                .map((p) => (
                  <span key={p.id} className={`pbtn2${t >= 8.4 && p.id === suspect?.id ? " on" : ""}`}>
                    {p.name}
                  </span>
                ))}
              <span className="pbtn2">Nobody yet</span>
            </div>
            <span className={`pbtn${t >= 8.9 ? " press" : ""}`}>{t >= 9.2 ? "Voted ✓" : "Vote"}</span>
          </Phone>
        )}
      </div>
    </div>
  );
}

// 7. How it ends: the two endings, side by side.
function Ends({ t }: SceneProps) {
  return (
    <div className="tb-scene ends">
      <div className={`end good${t < 4.1 ? " cur" : ""}`}>
        <div className="bgimg" style={{ backgroundImage: `url(${bg("dawn")})` }} />
        <span className="lbl">Crew wins</span>
        <h4>Saboteur in the airlock</h4>
        <div className="watches">
          {[1, 2, 3, 4].map((w) => (
            <span key={w} className={t >= 0.9 + w * 0.22 ? "on" : ""}>
              Watch {w}
            </span>
          ))}
        </div>
        <p>Vote them out before the end of watch 4.</p>
      </div>
      <div className={`end bad${t >= 4.1 ? " cur" : ""}`}>
        <div className="bgimg" style={{ backgroundImage: `url(${bg("wreck")})` }} />
        <span className="lbl">Saboteur wins</span>
        <h4>Air 0:00</h4>
        <p className={t >= 5.3 ? "" : "hide"}>…or still aboard after watch 4.</p>
      </div>
    </div>
  );
}

const SCENES: Record<string, (p: SceneProps) => ReactNode> = {
  "tb-brief-open": Dive,
  "tb-brief-air": Air,
  "tb-brief-pairs": Pairs,
  "tb-brief-hands": Hands,
  "tb-brief-sab2": Saboteur,
  "tb-brief-vote": Vote,
  "tb-brief-win": Ends,
};

// The scene's clock, in seconds of the captain's recording: it holds at the start until his line
// begins (he may still be finishing the last one), follows his place while he reads, and carries on
// by itself afterwards. Muted or blocked, it simply runs on the card's own clock.
// Where the captain last was in each line, and the card's clock then (kept outside React: it only
// carries the scene on once his line has ended).
const lastAt = new Map<string, { pos: number; at: number }>();
export function useLineTime(id: string, clock: number) {
  const pos = sound().position(id);
  if (pos !== null) {
    lastAt.set(id, { pos, at: clock });
    return pos;
  }
  const seen = lastAt.get(id);
  if (seen && clock >= seen.at) return seen.pos + (clock - seen.at);
  return sound().willRead() ? 0 : clock;
}

// The scene for one card. Keyed by the card, so each starts fresh.
export function BriefScene({ view, id, t }: { view: View; id: string; t: number }) {
  return <BriefStage view={view} id={id} t={t} key={id} />;
}
function BriefStage({ view, id, t }: { view: View; id: string; t: number }) {
  const Scene = SCENES[id];
  const lt = useLineTime(id, t);
  if (!Scene) return null;
  const example = id === "tb-brief-pairs" || id === "tb-brief-vote";
  return (
    <div className="tb-stage" key={id}>
      {example && <span className="example">Example</span>}
      <Scene view={view} t={Math.max(0, lt)} />
    </div>
  );
}
