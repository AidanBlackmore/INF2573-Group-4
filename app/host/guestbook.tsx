"use client";

// Marlowe Manor's guest book on the TV, the lobby after the intro (see lib/gathering/onboarding.ts).
// The book opens with pages from earlier parties fluttering past. As each player finishes on their
// phone (signs the book and answers three questions), the quill writes their signature in beside
// their portrait and an arrival time; without signatures (an older database) it writes their name in
// a handwriting font. When the host taps "Start the night", the book shuts, slides to the middle and
// is sealed with wax, and then the roles go out.
//
// The look follows a storybook: red leather boards with brass corners, aged parchment pages inside
// a printed floral border, a headpiece over the title. It's a fixed 1000 × 600 scene scaled to fit,
// with real 3D: page blocks and board covers with thickness, a front cover that swings on the spine,
// and loose pages that flip over.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { sound } from "@/lib/gathering/sound";
import { Line } from "../_ui/bits";

// One guest in the book: their portrait, and their signature from the phone (null: write the name).
export type BookEntry = { id: string; name: string; pic: string; strokes: number[][][] | null };

const W = 1000, H = 600;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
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

export function GuestBook({ entries, total, waiting, closing, canStart, busy, onStart }: {
  entries: BookEntry[]; total: number; waiting: string[]; closing: boolean; canStart: boolean; busy: boolean; onStart: () => void;
}) {
  const latest = useRef({ entries, closing });
  useEffect(() => {
    latest.current = { entries, closing };
  });
  const [shut, setShut] = useState(false);

  // Scale the scene to the space it has.
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setK(Math.min(e.contentRect.width / (W - 60), e.contentRect.height / (H - 50))));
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

  // The book opens, then writes in each guest as they finish, in the order they finished, until the
  // night starts; then it writes in anyone still waiting (quickly), shuts and is sealed.
  useLayoutEffect(() => {
    const e = engine.current;
    e.alive = true;
    if (e.started) return () => void (e.alive = false);
    e.started = true;
    const b = book.current!;
    b.className = "gb-book instant closed centred";
    void (async () => {
      await frame();
      b.classList.remove("instant");
      await sleep(500);
      if (!e.alive) return;
      if (!latest.current.closing) await openBook(e);
      let written = 0;
      while (e.alive) {
        const now = latest.current;
        if (written < now.entries.length) {
          await frame();
          await writeName(e, written, now.closing ? 900 : 2300);
          written++;
          // Nobody else yet: the quill moves off the page, out of the way of the signatures.
          if (written >= latest.current.entries.length && !latest.current.closing) await glide(e, { x: 975, y: 470 }, 600);
          continue;
        }
        if (now.closing) break;
        await sleep(200);
      }
      if (!e.alive) return;
      await sleep(300);
      setShut(true);
      await shutBook(e);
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
    await glide(e, stagePoint(svg, bb.x, 44), 450);
    const dur = Math.max(900, ms - 450), sc = sound().scratch(), t0 = performance.now();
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
        // The last page to land is the title page, which is already there underneath.
        const fb = f.querySelector(".fb")!;
        fb.querySelector(".gb-old")?.remove();
        fb.insertAdjacentHTML("afterbegin", `<div class="gb-title">${tp.innerHTML}</div>`);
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
    await glide(e, { x: 990, y: 590 }, 500);
    q?.classList.remove("on");
    await sleep(500);
    if (!e.alive) return;
    // The cover closes over the pages (no pages fluttering back: while the book closes and slides
    // to the middle they stuck out past the stage).
    sound().whoosh(1);
    b.classList.add("closed");
    await sleep(1500);
    if (!e.alive) return;
    if (flips.current) flips.current.style.display = "none";
    sound().bookShut();
    scene.current?.classList.add("gb-thump");
    setTimeout(() => scene.current?.classList.remove("gb-thump"), 400);
    puff(dust.current, 700, 470, 70);
    await sleep(500);
    b.classList.add("centred");
    await sleep(1100);
    if (!e.alive) return;
    b.classList.add("sealed");
    setTimeout(() => {
      if (!e.alive) return;
      sound().seal();
      puff(dust.current, 500, 420, 40);
    }, 500);
  }

  return (
    <>
      <span className="eyebrow">{shut ? "Everyone is here" : "The guest book · sign and answer on your phone"}</span>
      <div className="gb-box" ref={box}>
        <div className="gb-scene" ref={scene} style={{ transform: `translate(-50%, -50%) scale(${k})`, visibility: k ? "visible" : "hidden" }}>
          <div className="gb-desk">
            <div className="gb-book" ref={book}>
              <div className="gb-shadow" />
              <div className="gb-right">
                <div className="gb-skin gb-base">
                  <i className="gb-cap tr" />
                  <i className="gb-cap br" />
                </div>
                <i className="gb-blk bot" />
                <i className="gb-blk fore" />
                <div className="gb-pages">
                  <div className="gb-tex" />
                  <div className="gb-orn" />
                  <div className="gb-spine" />
                  <div className="gb-reg">
                    <div className="gb-reg-head">
                      <span>Guest</span>
                      <span>Signature</span>
                      <span>Arrived</span>
                    </div>
                    <div ref={rows}>
                      {entries.map((g, i) => (
                        <div className="gb-row" key={g.id}>
                          <i className="gb-pic" style={{ backgroundImage: `url(${g.pic})` }} />
                          <svg className="gb-sig" viewBox="0 0 250 60" preserveAspectRatio="xMinYMid meet">
                            <defs>
                              <clipPath id={`gb-ink-${i}`}>
                                <rect x="0" y="-20" width="0" height="100" />
                              </clipPath>
                            </defs>
                            {g.strokes && g.strokes.length ? (
                              // Their own signature, drawn on their phone.
                              <g className="ink drawn wet" clipPath={`url(#gb-ink-${i})`}>
                                {g.strokes.map((st, k) => (
                                  <path key={k} d={st.map(([x, y], j) => `${j ? "L" : "M"}${(6 + x * 150).toFixed(1)} ${(2 + y * 60).toFixed(1)}`).join(" ")} />
                                ))}
                              </g>
                            ) : (
                              <text x="6" y="44" clipPath={`url(#gb-ink-${i})`} className="ink wet" style={{ fontFamily: HANDS[i % HANDS.length].font, fontSize: `${HANDS[i % HANDS.length].size}px` }}>
                                {g.name}
                              </text>
                            )}
                          </svg>
                          <span className="gb-when">
                            {g.strokes && g.strokes.length ? <b className="gb-who">{g.name}</b> : null}
                            {arrived(i)}
                          </span>
                        </div>
                      ))}
                      {Array.from({ length: Math.max(0, 6 - entries.length) }, (_, i) => (
                        <div className="gb-row" key={`blank${i}`} />
                      ))}
                    </div>
                  </div>
                  <span className="gb-pnum">— ii —</span>
                </div>
              </div>
              <div className="gb-leaf">
                <div className="gb-skin gb-inner">
                  <i className="gb-cap tl" />
                  <i className="gb-cap bl" />
                </div>
                <i className="gb-blk bot" />
                <i className="gb-blk fore" />
                <div className="gb-face front">
                  <div className="gb-pages">
                    <div className="gb-tex" />
                    <div className="gb-orn" />
                    <div className="gb-spine" />
                    <div className="gb-title" ref={title}>
                      <Flourish className="gb-head" />
                      <span className="k">Marlowe Manor</span>
                      <div className="h">Visitors&apos; Book</div>
                      <div className="d">Lord Fenwick&apos;s birthday dinner</div>
                      <Flourish className="gb-tail" />
                      <div className="gb-kindly">Kindly sign upon arrival</div>
                      <div className="gb-colophon">
                        <span>First guest · 1874</span>
                        <span>This volume · 1891</span>
                        <i />
                        <em>Whoso signeth here is a guest of this house, and shall be known by what he leaves behind.</em>
                      </div>
                    </div>
                  </div>
                  <div className="gb-tab" aria-hidden>
                    <QuillMark />
                  </div>
                </div>
                <div className="gb-face back">
                  <div className="gb-skin">
                    <i className="gb-cap tl" />
                    <i className="gb-cap tr" />
                    <i className="gb-cap bl" />
                    <i className="gb-cap br" />
                  </div>
                  <Cover />
                  <div className="gb-glint" />
                  <div className="gb-seal" />
                </div>
              </div>
              <div className="gb-flips" ref={flips} />
            </div>
          </div>
          <div className="gb-quill" ref={quill}>
            <Quill />
          </div>
          <canvas className="gb-dust" ref={dust} width={W} height={H} />
        </div>
      </div>
      <div className="gb-foot">
        <Line id={shut || closing ? "book-2" : "book-1"} />
        {!closing && (
          <>
            <span className="gb-count">
              <b>
                {entries.length} of {total}
              </b>{" "}
              in the book{waiting.length ? ` · waiting for ${waiting.join(", ")}` : ""}
            </span>
            <button className="btn" disabled={!canStart || busy} onClick={onStart}>
              Start the night
            </button>
          </>
        )}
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

// The front cover: red leather with a gilt frame, gilt corner pieces and the title stamped in gold.
function Cover() {
  const corner = (cls: string) => (
    <svg className={`gb-corner ${cls}`} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M6 58 V6 H58" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <path d="M6 6 C 20 8, 26 14, 28 28 C 14 26, 8 20, 6 6 Z" fill="currentColor" opacity=".85" />
      <path d="M16 6 c 10 2 16 6 20 14 M6 16 c 2 10 6 16 14 20" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="30" cy="30" r="3" fill="currentColor" />
    </svg>
  );
  return (
    <div className="gb-cover">
      <div className="gb-frame" />
      {corner("tl")}
      {corner("tr")}
      {corner("bl")}
      {corner("br")}
      <Flourish className="gb-cover-orn" />
      <span className="t1">Marlowe Manor</span>
      <span className="t2">Visitors&apos; Book</span>
      <span className="t3">MDCCCXCI</span>
      <Flourish className="gb-cover-orn flip" />
    </div>
  );
}

// A printer's ornament: scrolls either side of a flower, for the title page and the cover.
function Flourish({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 240 40" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <path d="M120 20 C 104 6, 86 6, 78 16 C 72 24, 82 30, 88 24 C 92 20, 88 15, 84 17" />
        <path d="M120 20 C 136 6, 154 6, 162 16 C 168 24, 158 30, 152 24 C 148 20, 152 15, 156 17" />
        <path d="M78 22 C 60 34, 34 30, 14 20 M162 22 C 180 34, 206 30, 226 20" />
        <path d="M44 27 c -4 -6 -12 -6 -14 0 M196 27 c 4 -6 12 -6 14 0" />
        <path d="M120 20 C 112 30, 100 34, 92 32 M120 20 C 128 30, 140 34, 148 32" />
      </g>
      <g fill="currentColor">
        <circle cx="120" cy="20" r="4" />
        <path d="M120 6 C 124 12, 124 14, 120 16 C 116 14, 116 12, 120 6 Z" />
        <path d="M120 34 C 124 28, 124 26, 120 24 C 116 26, 116 28, 120 34 Z" />
        <circle cx="14" cy="20" r="2" />
        <circle cx="226" cy="20" r="2" />
      </g>
    </svg>
  );
}

// The quill on the bookmark tab.
function QuillMark() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path d="M8 34 C 14 24, 22 14, 34 4 C 30 14, 26 18, 20 24 C 24 22, 27 20, 30 18 C 24 26, 16 30, 8 34 Z" fill="#f3ead8" stroke="#2a2a36" strokeWidth="1.6" />
      <path d="M8 34 L 26 14" stroke="#2a2a36" strokeWidth="1.2" />
    </svg>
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
