"use client";

// Marlowe Manor's guest book on the TV (the first part of the manor's onboarding; see
// lib/gathering/onboarding.ts). The book opens with its pages fluttering past; a quill writes each
// guest's signature in (signed on their phone: book_sign), beside their portrait and an arrival
// time, once everyone has signed. Then the book shuts, slides to the middle and is sealed with wax,
// and the TV tells the database (book_done) so the phones and the intro carry on.
//
// The book is a fixed 1000 × 600 scene scaled to fit, with real 3D: page blocks and board covers
// with thickness, a front cover that swings on the spine, and loose pages that flip over.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Player, View } from "@/lib/gathering/game";
import { BOOK_FIRST_NAME_AT, BOOK_NAME_MS, BOOK_OPEN_AT } from "@/lib/gathering/onboarding";
import { sound } from "@/lib/gathering/sound";
import { Line, picOf } from "../_ui/bits";

const W = 1000, H = 600;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// The quill writing everyone in and the book shutting run this many times faster than first
// designed (asked for on December 3, 2026, to keep the live demo short). The book opens while
// everyone is still signing, so the opening keeps its pace. The CSS side is .gb-quick in guestbook.css.
const QUICK = 2.25;
const frame = () => new Promise((r) => requestAnimationFrame(r));
// Arrival times in the book, as if it were 1891: one guest every two minutes from 7:40.
const arrived = (i: number) => `7:${String(40 + i * 2).padStart(2, "0")} pm`;
// One hand per guest, in turn (fonts in app/layout.tsx), at the size that suits each.
const HANDS = [
  { font: "var(--font-sig-a)", size: 46 },
  { font: "var(--font-sig-b)", size: 46 },
  { font: "var(--font-sig-c)", size: 34 },
  { font: "var(--font-kalam)", size: 28 },
];
const LINE_W = 236;

// Pages from earlier parties, so the pages flicking past each look different.
const PARTIES = [
  ["Midsummer supper", "21st of June, 1888", ["Hon. Arthur Pell", "Mrs Agatha Rook", "Capt. H. Dunmore", "Miss E. Wren"]],
  ["The hunt breakfast", "3rd of November, 1888", ["Sir Roland Ashby", "Lady Ashby", "Rev. T. Mallory"]],
  ["Christmas Eve", "24th of December, 1888", ["Col. J. Pemberton", "Mrs Pemberton", "Dr Silas Crane", "Miss Ivy Crane", "Mr Bertram Hale"]],
  ["A shooting weekend", "12th of August, 1889", ["Lord Harcourt", "Mr F. Gaunt", "Major Lyle"]],
  ["Lady Fenwick's birthday", "9th of March, 1890", ["Mrs Clara Doyle", "Miss Rose Doyle", "Mr Edmund Sharpe", "Prof. A. Quill"]],
  ["The summer fête", "2nd of August, 1890", ["Rev. & Mrs Mallory", "Mr George Tate", "Miss Lavinia Hart"]],
  ["New Year's Eve", "31st of December, 1890", ["Sir Roland Ashby", "Capt. H. Dunmore", "Mrs Agatha Rook", "Mr Bertram Hale"]],
  ["A quiet dinner", "6th of May, 1891", ["Dr Silas Crane", "Miss E. Wren"]],
] as const;
const FONTS = ["var(--font-sig-a)", "var(--font-sig-b)", "var(--font-sig-c)", "var(--font-kalam)"];
function oldPage(n: number) {
  const [what, when, names] = PARTIES[n % PARTIES.length];
  const rows = names
    .map((name, i) => `<div class="gb-orow" style="font-family:${FONTS[(n + i) % 4]};font-size:${FONTS[(n + i) % 4].includes("kalam") ? 22 : 32}px">${name}</div>`)
    .join("");
  return `<div class="gb-old"><div class="gb-ohead"><b>${what}</b><span>${when}</span></div>${rows}<span class="gb-onum">— ${n + 2} —</span></div>`;
}

type Book = NonNullable<View["book"]>;
export function GuestBook({ view, onSkip, onDone }: { view: View; onSkip: () => void; onDone: () => void }) {
  const guests = view.players.filter((p) => p.joined);
  // Guests sign on their phones; the book lists them in the order they signed.
  const reg: Book = view.book ?? { signed: {}, order: [], done_at: null };
  const signers = reg.order.map((id) => guests.find((p) => p.id === id)).filter((p): p is Player => Boolean(p));
  const latest = useRef(reg);
  useEffect(() => {
    latest.current = reg;
  });
  const [shut, setShut] = useState(false);

  // Scale the scene to the space it has.
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setK(Math.min(e.contentRect.width / W, e.contentRect.height / H)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scene = useRef<HTMLDivElement>(null);
  const book = useRef<HTMLDivElement>(null);
  const quill = useRef<HTMLDivElement>(null);
  const flips = useRef<HTMLDivElement>(null);
  const dust = useRef<HTMLCanvasElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLDivElement>(null);

  const engine = useRef({ alive: true, started: false, at: { x: 980, y: 600 } });

  // The whole sequence, on the timetable from entering the story. Coming in late (a slow TV),
  // anything already past is shown done.
  useLayoutEffect(() => {
    const e = engine.current;
    e.alive = true;
    if (e.started) return () => void (e.alive = false);
    e.started = true;
    const b = book.current!;
    b.className = "gb-book instant closed centred";
    const t0 = new Date(view.room.phase_at).getTime();
    const until = (ms: number) => sleep(Math.max(0, t0 + ms - Date.now()));
    const n = guests.length;
    void (async () => {
      await frame();
      b.classList.remove("instant");
      await until(BOOK_OPEN_AT);
      if (!e.alive) return;
      await openBook(e);
      await until(BOOK_FIRST_NAME_AT);
      // Wait until every guest has signed on their phone, then the quill writes them in.
      while (e.alive && latest.current.order.length < n) await sleep(200);
      await frame();
      scene.current?.classList.add("gb-quick");
      for (let i = 0; i < n; i++) {
        if (!e.alive) return;
        // The closing line ("Everyone is here...", 4.6 s) starts two names from the end, once the
        // opening line is over, so it's heard in full even though the book now shuts faster.
        if (i === Math.max(0, n - 2) && sound().mayMoveOn("book-1")) setShut(true);
        await writeName(e, i, BOOK_NAME_MS - 700);
      }
      if (!e.alive) return;
      await sleep(600 / QUICK);
      setShut(true);
      await shutBook(e);
      // The intro would cut the closing line off: let it finish (never more than 5 s), and show the
      // sealed book for a moment.
      const t1 = performance.now();
      while (e.alive && !sound().mayMoveOn("book-2") && performance.now() - t1 < 5000) await sleep(100);
      if (e.alive) setTimeout(() => e.alive && onDone(), Math.max(300, 1800 / QUICK - (performance.now() - t1)));
    })();
    return () => {
      e.alive = false;
    };
    // Runs once: the book's state lives in the DOM from here on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- the moves ----------

  function stagePoint(svg: SVGSVGElement, x: number, y: number) {
    const ctm = svg.getScreenCTM(), s = scene.current?.getBoundingClientRect();
    if (!ctm || !s) return { x: 0, y: 0 };
    const p = new DOMPoint(x, y).matrixTransform(ctm);
    const scale = s.width / W || 1;
    return { x: (p.x - s.left) / scale, y: (p.y - s.top) / scale };
  }
  function putQuill(p: { x: number; y: number }, tilt = -6) {
    if (quill.current) quill.current.style.transform = `translate(${p.x - 10}px, ${p.y - 182}px) rotate(${tilt}deg)`;
  }
  async function glide(e: typeof engine.current, to: { x: number; y: number }, ms: number) {
    const from = e.at, t0 = performance.now();
    for (;;) {
      if (!e.alive) return;
      const t = Math.min(1, (performance.now() - t0) / ms), ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const p = { x: from.x + (to.x - from.x) * ease, y: from.y + (to.y - from.y) * ease - Math.sin(t * Math.PI) * 40 };
      putQuill(p, -4 + 10 * Math.sin(t * Math.PI));
      e.at = p;
      if (t >= 1) return;
      await frame();
    }
  }

  async function openBook(e: typeof engine.current) {
    const b = book.current!;
    b.classList.remove("closed", "centred");
    sound().whoosh(-1);
    await sleep(950);
    if (!e.alive) return;
    await flutter(e, 1, 6, 150, 760);
    // The page facing the register is the last party's, as on the page that just landed.
    if (title.current) {
      title.current.innerHTML = oldPage(PARTIES.length - 1);
      title.current.classList.add("was-title");
    }
    if (flips.current) flips.current.style.display = "none";
  }

  // Write guest i's name in their hand: the ink is revealed left to right behind the nib.
  async function writeName(e: typeof engine.current, i: number, ms: number) {
    const row = rows.current?.children[i] as HTMLElement | undefined;
    const svg = row?.querySelector("svg");
    const text = svg?.querySelector<SVGGraphicsElement>(".ink"), rect = svg?.querySelector("rect");
    if (!row || !svg || !text || !rect) return;
    await document.fonts.ready;
    // Long names shrink to fit the line.
    let bb = text.getBBox();
    if (bb.width > LINE_W && text.tagName === "text") {
      text.style.fontSize = `${parseFloat(text.style.fontSize) * (LINE_W / bb.width)}px`;
      bb = text.getBBox();
    }
    row.classList.add("pinned");
    quill.current?.classList.add("on");
    await glide(e, stagePoint(svg, bb.x, 44), 450 / QUICK);
    const dur = Math.max(900, ms - 450) / QUICK, sc = sound().scratch(), t0 = performance.now();
    for (;;) {
      if (!e.alive) return sc.stop();
      const t = Math.min(1, (performance.now() - t0) / dur);
      // Uneven speed and a little bounce, like a hand.
      rect.setAttribute("width", String(Math.max(0, bb.x + bb.width * (t + Math.sin(t * Math.PI * 7) * 0.012) + 4)));
      const at = stagePoint(svg, bb.x + bb.width * t, 40 + (Math.sin(t * 46) * 9 + Math.sin(t * 17) * 4) * 0.6);
      putQuill(at, -6 + Math.sin(t * 30) * 4);
      e.at = at;
      sc.set(0.35 + Math.abs(Math.cos(t * 46)) * 0.65);
      if (t >= 1) break;
      await frame();
    }
    sc.stop();
    rect.setAttribute("width", "400");
    row.classList.add("done");
  }

  // Loose pages turning over: right to left (dir 1, opening) or back (dir -1, closing). Each has the
  // blank register on its front and the title page on its back, so landing pages look like what's
  // already there and can be taken away.
  async function flutter(e: typeof engine.current, dir: 1 | -1, n: number, gap: number, dur: number) {
    const host = flips.current, tp = title.current;
    if (!host || !tp) return;
    host.innerHTML = "";
    host.style.display = "";
    const anims: Promise<unknown>[] = [];
    for (let i = 0; i < n; i++) {
      const f = document.createElement("div");
      f.className = "gb-flip";
      const k = dir > 0 ? i : n - 1 - i;
      f.innerHTML = `<div class="gb-fface ff">${oldPage(k * 2 + 1)}<i class="gb-fshade"></i></div><div class="gb-fface fb">${oldPage(k * 2)}<i class="gb-fshade"></i></div>`;
      if (dir > 0 && i === n - 1) {
        const fb = f.querySelector(".fb")!;
        fb.querySelector(".gb-old")?.remove();
        fb.insertAdjacentHTML("afterbegin", oldPage(PARTIES.length - 1));
      }
      host.appendChild(f);
      const z = 1 + (dir > 0 ? n - i : i) * 0.5, a0 = dir > 0 ? 0 : -180, a1 = dir > 0 ? -180 : 0;
      const at = (t: number) => a0 + (a1 - a0) * t;
      const opts: KeyframeAnimationOptions = { duration: dur * (0.9 + Math.random() * 0.2), delay: i * gap, easing: "cubic-bezier(.4,.05,.3,1)", fill: "both" };
      f.querySelectorAll(".gb-fshade").forEach((s) => s.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.5 }, { opacity: 0 }], opts));
      setTimeout(() => e.alive && sound().pageTurn(), i * gap + 60);
      anims.push(
        f.animate(
          [
            { transform: `translateZ(${z}px) rotateY(${a0}deg)` },
            { transform: `translateZ(${z + 16}px) rotateY(${at(0.35)}deg) skewY(${-3 * dir}deg)`, offset: 0.35 },
            { transform: `translateZ(${z + 18}px) rotateY(${at(0.62)}deg) skewY(${2.5 * dir}deg)`, offset: 0.62 },
            { transform: `translateZ(${z}px) rotateY(${a1}deg)` },
          ],
          opts,
        ).finished,
      );
    }
    await Promise.all(anims).catch(() => {});
  }

  async function shutBook(e: typeof engine.current) {
    const b = book.current!, q = quill.current;
    if (!e.alive) return;
    await glide(e, { x: 990, y: 590 }, 500 / QUICK);
    q?.classList.remove("on");
    await sleep(500 / QUICK);
    if (!e.alive) return;
    // The cover closes over the pages (no pages fluttering back: while the book closes and slides
    // to the middle they stuck out past the stage).
    sound().whoosh(1);
    b.classList.add("closed");
    await sleep(1500 / QUICK);
    if (!e.alive) return;
    if (flips.current) flips.current.style.display = "none";
    sound().bookShut();
    scene.current?.classList.add("gb-thump");
    setTimeout(() => scene.current?.classList.remove("gb-thump"), 400);
    puff(dust.current, 700, 470, 70);
    await sleep(500 / QUICK);
    b.classList.add("centred");
    await sleep(1100 / QUICK);
    if (!e.alive) return;
    b.classList.add("sealed");
    setTimeout(() => {
      if (!e.alive) return;
      sound().seal();
      puff(dust.current, 500, 420, 40);
    }, 500 / QUICK);
  }

  return (
    <>
      <span className="eyebrow">{shut ? "Everyone is here" : "The guest book · sign on your phone"}</span>
      <div className="gb-box" ref={box}>
        <div className="gb-scene" ref={scene} style={{ transform: `translate(-50%, -50%) scale(${k})`, visibility: k ? "visible" : "hidden" }}>
          <div className="gb-desk">
            <div className="gb-book" ref={book}>
              <div className="gb-shadow" />
              <div className="gb-right">
                <div className="gb-skin gb-base" />
                <i className="gb-blk bot" />
                <i className="gb-blk fore" />
                <div className="gb-pages">
                  <div className="gb-tex" />
                  <div className="gb-spine" />
                  <div className="gb-reg">
                    <div className="gb-reg-head">
                      <span />
                      <span>Signature</span>
                      <span>Arrived</span>
                    </div>
                    <div ref={rows}>
                      {signers.map((p, i) => {
                        const strokes = reg.signed[p.id];
                        return (
                          <div className="gb-row" key={p.id}>
                            <i className="gb-pic" style={{ backgroundImage: `url(${picOf(p)})` }} />
                            <svg className="gb-sig" viewBox="0 0 250 60" preserveAspectRatio="xMinYMid meet">
                              <defs>
                                <clipPath id={`gb-ink-${i}`}>
                                  <rect x="0" y="-20" width="0" height="100" />
                                </clipPath>
                              </defs>
                              {strokes && strokes.length ? (
                                // Their own signature, drawn on their phone.
                                <g className="ink drawn wet" clipPath={`url(#gb-ink-${i})`}>
                                  {strokes.map((st, k) => (
                                    <path key={k} d={st.map(([x, y], j) => `${j ? "L" : "M"}${(6 + x * 150).toFixed(1)} ${(2 + y * 60).toFixed(1)}`).join(" ")} />
                                  ))}
                                </g>
                              ) : (
                                <text x="6" y="44" clipPath={`url(#gb-ink-${i})`} className="ink wet" style={{ fontFamily: HANDS[i % HANDS.length].font, fontSize: `${HANDS[i % HANDS.length].size}px` }}>
                                  {p.name ?? "Guest"}
                                </text>
                              )}
                            </svg>
                            <span className="gb-when">
                              {strokes && strokes.length ? <b className="gb-who">{p.name}</b> : null}
                              {arrived(i)}
                            </span>
                          </div>
                        );
                      })}
                      {Array.from({ length: Math.max(0, 6 - signers.length) }, (_, i) => (
                        <div className="gb-row" key={`blank${i}`} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div className="gb-leaf">
                <div className="gb-skin gb-inner" />
                <i className="gb-blk bot" />
                <i className="gb-blk fore" />
                <div className="gb-face front">
                  <div className="gb-pages">
                    <div className="gb-tex" />
                    <div className="gb-spine" />
                    <div className="gb-title" ref={title}>
                      <span className="k">MARLOWE MANOR</span>
                      <div className="h">Visitors&apos; Book</div>
                      <div className="rule" />
                      <div className="d">
                        Lord Fenwick&apos;s birthday dinner
                        <br />
                        Saturday, the 14th of November, 1891
                      </div>
                      <div className="gb-kindly">Kindly sign upon arrival</div>
                      <span className="num">— 1 —</span>
                    </div>
                  </div>
                </div>
                <div className="gb-face back">
                  <div className="gb-skin" />
                  <Cover />
                  <div className="gb-glint" />
                  <div className="gb-seal" />
                </div>
              </div>
              <div className="gb-flips" ref={flips} />
              <div className="gb-ribbon" />
            </div>
          </div>
          <div className="gb-quill" ref={quill}>
            <Quill />
          </div>
          <canvas className="gb-dust" ref={dust} width={W} height={H} />
        </div>
      </div>
      <div className="gb-foot">
        <Line id={shut ? "book-2" : "book-1"} />
        {!shut && (
          <span className="gb-count">
            <b>
              {signers.length} of {guests.length}
            </b>{" "}
            signed{signers.length < guests.length ? ` · waiting for ${guests.filter((g) => !reg.order.includes(g.id)).map((g) => g.name).join(", ")}` : ""}
          </span>
        )}
        <button className="btn quiet" onClick={onSkip}>
          Skip
        </button>
      </div>
    </>
  );
}

type Mote = { x: number; y: number; vx: number; vy: number; life: number; r: number };
function puff(canvas: HTMLCanvasElement | null, x: number, y: number, n: number) {
  const c = canvas?.getContext("2d");
  if (!c || !canvas) return;
  const motes: Mote[] = Array.from({ length: n }, () => ({
    x: x + (Math.random() - 0.5) * 420, y: y + (Math.random() - 0.5) * 40,
    vx: (Math.random() - 0.5) * 2.4, vy: -Math.random() * 1.6 - 0.2, life: 1, r: 1 + Math.random() * 2.4,
  }));
  const step = () => {
    c.clearRect(0, 0, canvas.width, canvas.height);
    let alive = 0;
    for (const m of motes) {
      if (m.life <= 0) continue;
      alive++;
      m.x += m.vx; m.y += m.vy; m.vy += 0.01; m.life -= 0.012;
      c.fillStyle = `rgba(240,220,180,${m.life * 0.5})`;
      c.beginPath();
      c.arc(m.x, m.y, m.r, 0, 7);
      c.fill();
    }
    if (alive) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// The front cover, drawn like the game's art: ink frame and corners, the candle sketch, a taped label.
function Cover() {
  const corner = (cls: string) => (
    <svg className={`gb-corner ${cls}`} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M4 60 V4 H60" fill="none" stroke="#141414" strokeWidth="4" />
      <path d="M4 4 L22 22 M12 4 C 12 14, 14 16, 22 22 C 16 14, 14 12, 4 12" fill="none" stroke="#141414" strokeWidth="2" />
      <path d="M8 8 l6 0 M8 11 l4 0 M30 10 c 6 -4 12 -4 18 0 M10 30 c -4 6 -4 12 0 18" fill="none" stroke="#141414" strokeWidth="1.6" />
      <circle cx="22" cy="22" r="3" fill="#141414" />
    </svg>
  );
  return (
    <div className="gb-cover">
      <div className="gb-frame" />
      {corner("tl")}
      {corner("tr")}
      {corner("bl")}
      {corner("br")}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="gb-emblem" src="/figma/sketch-candle.jpg" alt="" />
      <div className="gb-label">
        <i className="gb-tape" />
        <span className="t1">MARLOWE MANOR</span>
        <span className="t2">VISITORS&apos; BOOK</span>
        <span className="t3">Lord Fenwick&apos;s guests, 1891</span>
      </div>
      <span className="t4">KINDLY SIGN UPON ARRIVAL</span>
    </div>
  );
}

function Quill() {
  return (
    <svg viewBox="0 0 120 190" aria-hidden="true">
      <path d="M14 178 C 30 140, 52 96, 108 8 C 96 40, 86 58, 70 80 C 84 72, 92 66, 100 58 C 84 92, 62 116, 38 140 C 30 150, 22 162, 14 178 Z" fill="#efe6d2" stroke="#141414" strokeWidth="2.2" />
      <path d="M14 178 C 40 128, 70 70, 108 8" fill="none" stroke="#141414" strokeWidth="1.8" />
      <path d="M60 96 l10 -2 M52 110 l11 -3 M45 123 l10 -3 M72 74 l10 -3 M82 56 l9 -4 M66 86 l9 -3" stroke="#141414" strokeWidth="1.1" />
      <path d="M8 186 L14 172 L19 175 Z" fill="#141414" />
    </svg>
  );
}
