"use client";

import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { secondsSince, storyProps, track, winnerOf } from "@/lib/analytics";
import {
  BEATS, LOCK_NAME, MEET_PROMPTS, PLAN, STORIES, TITLE, WIRE_HEX, chapterOf, names, noteText, roomName, type RoomKey, type Sky,
} from "@/lib/gathering/content";
import {
  TIMED, act, alive, clues, nameOf, playerOf, useAdvanceWhenDue, useGame, useSecondsLeft, useTbTick, type View,
} from "@/lib/gathering/game";
import { sound, type SoundSettings, type Track } from "@/lib/gathering/sound";
import { ensureSignedIn, errorMessage, supabase } from "@/lib/supabase";
import { Art, Avatar, KnifeSvg, Line, Ring, Tag, ageOf, colorOf, since, useNarratedStep } from "../_ui/bits";
import { HousePlan } from "../_ui/house";
import { INTRO, introAt, remember, seen } from "@/lib/gathering/onboarding";
import { GuestBook } from "./guestbook";
import { PHONE_FOR, marloweFocus } from "@/lib/gathering/focus";
import { Weather, type WeatherHandle } from "../_ui/weather";
import { TbBackdrop, TrappedTv, useTrappedTv } from "./trapped";
import { useLineTime } from "./briefing";

// This tab's room, so a reload rejoins it. sessionStorage: per tab, kept across reloads.
const TV_ROOM_KEY = "gathering:tv-room";
function readTvRoom(): string | null {
  try {
    return sessionStorage.getItem(TV_ROOM_KEY);
  } catch {
    return null;
  }
}
function keepTvRoom(id: string) {
  try {
    sessionStorage.setItem(TV_ROOM_KEY, id);
  } catch {}
}

export default function TvScreen({ feedbackUrl }: { feedbackUrl: string | null }) {
  const [roomId, setRoomId] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);

  // Sign in, then open a room. A new tab gets a fresh code and lobby; a reload of the same tab (a
  // refresh, a crashed or reopened tab) goes back to the room it had, so a game in progress isn't
  // lost and the phones aren't stranded. "New game" is the way to start over.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await ensureSignedIn();
        if (cancelled) return;
        const kept = readTvRoom();
        if (kept) {
          const { data: v, error: e } = await supabase.rpc("get_view", { p_room_id: kept });
          if (!e && v?.is_tv) {
            if (!cancelled) setRoomId(kept);
            return;
          }
        }
        const { data, error } = await supabase.rpc("create_room");
        if (error) throw error;
        track("room_created", { room_id: data.id });
        keepTvRoom(data.id);
        if (!cancelled) setRoomId(data.id);
      } catch (e) {
        if (!cancelled) setFatal(errorMessage(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const newRoom = useCallback(async () => {
    const { data, error } = await supabase.rpc("create_room");
    if (error) return setFatal(error.message);
    track("room_created", { room_id: data.id });
    keepTvRoom(data.id);
    setRoomId(data.id);
  }, []);

  const { view, reload, now } = useGame(roomId);

  if (fatal) {
    return (
      <div className="gathering tv-page">
        <section className="tv" data-scene="join" data-world="shell">
          <p className="big">Something went wrong.</p>
          <p className="muted">{fatal}</p>
        </section>
      </div>
    );
  }
  return view ? (
    <Tv view={view} reload={reload} now={now} onNewRoom={newRoom} feedbackUrl={feedbackUrl} />
  ) : (
    <div className="gathering tv-page">
      {/* The Gathering's own dark screen while the room is made, not a story's (Marlowe's hall used to flash up here). */}
      <section className="tv" data-scene="join" data-world="shell">
        <p className="muted">Setting up The Gathering…</p>
      </section>
    </div>
  );
}

const INTRO_IDS = INTRO.map((b) => b.id);

type TvProps = { view: View; reload: () => Promise<void>; now: () => number; onNewRoom: () => void; feedbackUrl: string | null };

function Tv({ view, reload, now, onNewRoom, feedbackUrl }: TvProps) {
  const { phase, round } = view.room;
  const left = useSecondsLeft(view, now);
  useAdvanceWhenDue(view, left, reload);
  useTbTick(view, now, reload);
  const tv = useRef<HTMLElement>(null);
  const weather = useRef<WeatherHandle>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (fn: string, args: Record<string, unknown> = {}) => {
      setBusy(true);
      setError(null);
      try {
        await act(reload, fn, { p_room_id: view.room.id, ...args });
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
    },
    [reload, view.room.id],
  );
  const next = () => run("host_next", { p_phase: phase });

  // Where we are: The Gathering's lobby, its story browser, or inside a story.
  const story = STORIES[view.room.focus] ?? STORIES[0];
  const deepSea = phase.startsWith("tb_");
  const world = phase === "join" ? "shell" : phase === "browse" ? "browse" : deepSea ? "deep" : "marlowe";
  const sky: Sky = phase === "join" ? "stars" : phase === "browse" ? story.sky : deepSea ? "bubbles" : "rain";
  const music: Track | null = world === "marlowe" ? "marlowe" : deepSea ? "deep" : phase === "browse" ? story.music : null;
  const trapped = useTrappedTv(view, now, tv);
  useSoundCues(view, left, weather, music, sky === "rain");
  const abandon = useAnalytics(view);
  const go = (to: number, dir: number) => void run("browse_story", { p_to: (to + STORIES.length) % STORIES.length, p_dir: dir });

  // Arrow keys browse the stories; Enter is the main button.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if (phase === "browse" && e.key === "ArrowRight") go(view.room.focus + 1, 1);
      else if (phase === "browse" && e.key === "ArrowLeft") go(view.room.focus - 1, -1);
      else if (phase === "browse" && e.key === "Enter" && story.open) void run("enter_story");
      else if (phase === "join" && e.key === "Enter") void run("we_are_in");
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  // Stepping into a story: a flash and the title (1.8 s), then the manor fades up from black.
  const [, redraw] = useState(0);
  const entered = phase === "lobby" ? ageOf(view.room.phase_at) : Infinity;
  // Then the guest book (guestbook.tsx): everyone signs on their phone, the quill writes them all in
  // and the TV shuts the book (book_done). Then the intro (lib/gathering/onboarding.ts): four short
  // beats on what's going on, timed from when the book shut, so the phones know when it ends. Once
  // per room on this TV. Everyone tapping Skip on their phone skips it (rooms.mskip).
  // "Next" jumps ahead on this TV only: `jump` is how far ahead of the clock the TV has got.
  const bookDone = view.book?.done_at ?? null;
  const bookLen = bookDone ? new Date(bookDone).getTime() - new Date(view.room.phase_at).getTime() : 10 * 60 * 1000;
  const [jump, setJump] = useState({ at: "", ms: 0 });
  const ahead = jump.at === view.room.phase_at ? jump.ms : 0;
  const clock = entered + ahead;
  const bookOn = phase === "lobby" && !bookDone && seen("book", view.room.id) === null;
  const clockIntro = introAt(clock - bookLen);
  // The beat on screen follows the clock but waits for the narrator to finish its line.
  const introStep = useNarratedStep(INTRO_IDS, phase === "lobby" && !bookOn ? (clockIntro.done ? INTRO.length : clockIntro.beat) : 0);
  const intro = { ...clockIntro, beat: Math.min(introStep, INTRO.length - 1), done: introStep >= INTRO.length };
  const [, setIntroSkip] = useState(0);
  const allSkipped = (view.mskip ?? []).length >= view.players.length;
  const introOn = phase === "lobby" && !bookOn && !intro.done && !allSkipped && seen("intro", view.room.id) === null;
  const skipBook = () => {
    sound().stop();
    remember("book", view.room.id, "skipped");
    void run("book_done");
  };
  const skipIntro = () => {
    sound().stop();
    remember("intro", view.room.id, "skipped");
    track("marlowe_intro_skipped", { room_id: view.room.id, story: "marlowe", beat: intro.beat + 1 });
    setIntroSkip((n) => n + 1);
  };
  const nextBeat = () => {
    // Next: stop the line being read. If the clock is already past this beat, that's all it takes.
    sound().stop();
    if (introStep < clockIntro.beat) return;
    if (intro.beat === INTRO.length - 1) {
      remember("intro", view.room.id, "watched");
      setIntroSkip((n) => n + 1);
      return;
    }
    const left = (1 - clockIntro.frac) * INTRO[clockIntro.beat].secs * 1000;
    setJump({ at: view.room.phase_at, ms: ahead + Math.ceil(left) + 30 });
  };
  useEffect(() => {
    if (phase !== "lobby") return;
    const at = new Date(view.room.phase_at).getTime() - ahead;
    let t = bookLen;
    const marks = [1800, 3300, t, ...INTRO.map((b) => (t += b.secs * 1000))];
    const timers = marks.map((ms) => setTimeout(() => redraw((n) => n + 1), Math.max(0, at + ms - Date.now())));
    return () => timers.forEach(clearTimeout);
  }, [phase, view.room.phase_at, bookLen, ahead]);
  useEffect(() => {
    if (phase === "lobby" && !bookOn && clock >= bookLen && seen("book", view.room.id) === null) remember("book", view.room.id, "watched");
  });
  useEffect(() => {
    if (phase === "lobby" && intro.done && seen("intro", view.room.id) === null) remember("intro", view.room.id, "watched");
  });

  // A line that appears inside a screen that changes by itself (Trapped Below's briefing cards, the
  // intro's beats) is read straight away, not at the next reload of the game (up to 4 s later, which
  // put the captain behind his own pictures).
  useEffect(() => {
    const el = tv.current;
    if (!el) return;
    let last = "";
    const mo = new MutationObserver(() => {
      const ids = [...el.querySelectorAll<HTMLElement>("[data-line]")].map((x) => x.dataset.line).join("|");
      if (ids !== last) {
        last = ids;
        redraw((n) => n + 1);
      }
    });
    mo.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-line"] });
    return () => mo.disconnect();
  }, []);

  // The narrator reads this screen's lines once.
  useLayoutEffect(() => {
    const ids = phase === "lobby" && !introOn && !bookOn ? [] : [...new Set([...(tv.current?.querySelectorAll<HTMLElement>("[data-line]") ?? [])].map((el) => el.dataset.line!))];
    sound().narrate(`${phase}:${round}:${ids.join("|")}`, ids);
  });

  const scene = phase === "discuss" && view.report ? "blackout" : phase;
  const deepScreen = () => <TrappedTv view={view} now={now} busy={busy} run={(fn, args) => void run(fn, args)} onAnother={() => run("another_story")} feedbackUrl={feedbackUrl} />;
  const screens: Record<string, () => React.ReactNode> = {
    tb_brief: deepScreen, tb_dive: deepScreen, tb_crew: deepScreen, tb_orders: deepScreen, tb_watch: deepScreen,
    tb_hands: deepScreen, tb_talk: deepScreen, tb_vote: deepScreen, tb_verdict: deepScreen, tb_end: deepScreen,
    join: () => <Join view={view} busy={busy} onGo={() => run("we_are_in")} />,
    browse: () => <Browse view={view} busy={busy} onGo={go} onEnter={() => run("enter_story")} />,
    lobby: () =>
      bookOn ? (
        <GuestBook view={view} onSkip={skipBook} onDone={() => void run("book_done")} />
      ) : introOn ? (
        <Intro view={view} beat={intro.beat} onSkip={skipIntro} onNext={nextBeat} />
      ) : (
        <Lobby view={view} busy={busy} onStart={() => run("start_game")} />
      ),
    roles: () => <Roles view={view} />,
    tasks: () => <Tasks view={view} busy={busy} onNext={next} />,
    quiet: () => <Quiet view={view} busy={busy} onNext={next} />,
    discuss: () => <Discuss view={view} busy={busy} onNext={next} />,
    meeting: () => <Meeting view={view} busy={busy} onNext={next} />,
    tally: () => <Tally view={view} busy={busy} onNext={next} />,
    revealed: () => <Revealed view={view} busy={busy} onNext={next} />,
    ended: () => <Ended view={view} busy={busy} onReplay={() => run("start_game")} onAnother={() => run("another_story")} feedbackUrl={feedbackUrl} />,
  };

  return (
    <div className="gathering tv-page">
      <SoundBar onNewRoom={() => { abandon("new_room"); onNewRoom(); }} />
      <section className={`tv${entered >= 1800 && entered < 3300 ? " arrive" : ""}`} data-scene={scene} data-world={world} ref={tv} aria-label="Shared TV screen">
        {deepSea && trapped.place && <TbBackdrop place={trapped.place} low={trapped.low} dark={trapped.dark} />}
        <Weather ref={weather} sky={sky} />
        {world === "marlowe" && (
          <div className="tv-head">
            <span>{TITLE}</span>
            <span className="code">
              Room <b>{view.room.code}</b>
            </span>
          </div>
        )}
        {screens[phase]()}
        {entered < 1800 && (
          <div className="entering" style={{ "--t": since(view.room.phase_at) } as CSSProperties}>
            <span>{TITLE}</span>
          </div>
        )}
        {error && <p className="report">{error}</p>}
        {world === "marlowe" && !introOn && !bookOn && <PhoneCue view={view} />}
        {TIMED.includes(phase) && <Ring left={left} total={view.room.total_secs} big />}
        <StartSound world={world} />
      </section>
    </div>
  );
}

// ---------- sound ----------

// Browsers play no sound on a page until someone clicks or presses a key on it (unless the site is
// allowed to autoplay: README, "Sound on the TV"). In Trapped Below nobody touches the TV, so the
// captain was never heard. When the browser is refusing sound, ask for one click; it goes as soon as
// anyone clicks anywhere or presses a key, and every line blocked so far is read then.
function StartSound({ world }: { world: string }) {
  const s = sound();
  const blocked = useSyncExternalStore(
    (fn) => s.onNarration(fn),
    () => s.needsClick && !s.settings.muted,
    () => false,
  );
  if (!blocked) return null;
  return (
    <div className={`start-sound ${world}`} role="button" tabIndex={0} aria-label="Click to start the sound">
      <div className="card">
        <SpeakerIcon off={false} />
        <b>Click anywhere to start</b>
        <span>The browser needs one click on the TV before the narrator and music can play.</span>
      </div>
    </div>
  );
}

function SpeakerIcon({ off }: { off: boolean }) {
  return (
    <svg className="spk" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" />
      {off ? <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /> : <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}

function SoundBar({ onNewRoom }: { onNewRoom: () => void }) {
  const [s, setS] = useState<SoundSettings | null>(null);
  useEffect(() => sound().subscribe(setS), []);
  if (!s) return <div className="tv-bar" />;
  const set = (patch: Partial<SoundSettings>) => sound().set(patch);
  return (
    <div className="tv-bar" role="group" aria-label="Sound">
      <button className="tool" aria-pressed={s.narrator} onClick={() => set({ narrator: !s.narrator })}>
        {s.narrator ? "Narrator on" : "Narrator off"}
      </button>
      <button className="tool" aria-pressed={s.music} onClick={() => set({ music: !s.music })}>
        {s.music ? "Pause music" : "Play music"}
      </button>
      <button className="tool" aria-pressed={s.effects} onClick={() => set({ effects: !s.effects })}>
        {s.effects ? "Effects on" : "Effects off"}
      </button>
      {/* Mute silences everything the TV plays (music, narrator, effects) and pauses the narrator mid-line;
          unmuting carries on from the same word. The slider is the master volume for all of it. */}
      <button className={`tool mute${s.muted ? " is-muted" : ""}`} aria-pressed={s.muted} aria-label={s.muted ? "Muted. Unmute" : "Mute all sound"} onClick={() => set({ muted: !s.muted })}>
        <SpeakerIcon off={s.muted || s.volume === 0} />
        {s.muted ? "Muted" : "Mute"}
      </button>
      <label className={`vol${s.muted ? " is-muted" : ""}`}>
        <span>Volume</span>
        <input type="range" min={0} max={100} step={5} value={s.volume} aria-label="Volume for music, narrator and effects" onChange={(e) => set({ volume: +e.target.value, muted: false })} />
        <output>{s.muted ? "muted" : `${s.volume}%`}</output>
      </label>
      <button
        className="tool"
        onClick={() => {
          if (confirm("Start a new game with a new code? Everyone will need to join again.")) onNewRoom();
        }}
      >
        New game
      </button>
    </div>
  );
}

// What just happened? Play the matching sound.
function useSoundCues(view: View, left: number, weather: React.RefObject<WeatherHandle | null>, music: Track | null, stormy: boolean) {
  const { phase, round, focus } = view.room;
  const solved = view.pairs?.filter((p) => p.solved).length ?? 0;
  const last = useRef<{ key: string; solved: number } | null>(null);
  const lastBeat = useRef<number | null>(null);

  useEffect(() => {
    const s = sound();
    s.setScene(phase, music, stormy);
    s.flash = () => weather.current?.flash();
  }, [phase, music, stormy, weather]);

  // The story browser: a whoosh as each story slides in; arriving at the manor brings lightning.
  const lastFocus = useRef<string | null>(null);
  useEffect(() => {
    const key = phase === "browse" ? `${focus}:${view.room.focus_at}` : null;
    const prev = lastFocus.current;
    lastFocus.current = key;
    if (!key || prev === null || prev === key) return;
    const s = sound();
    s.whoosh(view.room.focus_dir);
    if (STORIES[focus]?.sky === "rain") {
      const t = setTimeout(() => {
        weather.current?.flash();
        s.thunder(0.7);
      }, 650);
      return () => clearTimeout(t);
    }
  }, [phase, focus, view.room.focus_at, view.room.focus_dir, weather]);

  useEffect(() => {
    const s = sound();
    const key = `${phase}:${round}`;
    const prev = last.current;
    last.current = { key, solved };
    if (!prev) return; // first load: no sounds for a screen that was already showing
    if (prev.key !== key) {
      if (phase === "browse") s.whoosh(1);
      // Stepping into Marlowe Manor.
      if (phase === "lobby") {
        s.thunder(1);
        weather.current?.flash();
      }
      if (phase === "roles") {
        s.thunder(1);
        weather.current?.flash();
      }
      if (phase === "tasks") {
        setTimeout(() => s.chime(3), 900);
        // Eleven o'clock: "The dog won't stop barking."
        if (round === 3) setTimeout(() => s.bark(), 5200);
      }
      if (phase === "discuss" && view.report) {
        s.scream();
        setTimeout(() => s.sting(), 900);
      }
      if (phase === "revealed") s.gavel();
    } else if (phase === "tasks" && solved > prev.solved) {
      s.click();
    }
  }, [phase, round, solved, view.report, weather]);

  // Last 30 seconds: a light heartbeat, and a soft tick in the last 10.
  useEffect(() => {
    if (!TIMED.includes(phase) || left <= 0 || left > 30 || left === lastBeat.current) return;
    lastBeat.current = left;
    sound().heartbeat();
    if (left <= 10) setTimeout(() => sound().tick(), 500);
  }, [phase, left]);
}

// Group analytics come from the TV only, so each is counted once per room (see README).
// This hook sends the game-wide events for every story (same names and core properties,
// so stories can be compared) plus Marlowe Manor's own `marlowe_*` events.
// Trapped Below's own `trapped_*` events come from `useTrappedTv`.
// Returns `abandon`, for when the TV leaves a game before its ending.
// Roles are dealt in the first of these; the rest are the game itself. A game counts as
// started at the first of them the TV sees, so a TV that misses a screen still counts it.
const PLAY_PHASES = ["roles", "tasks", "quiet", "discuss", "meeting", "tally", "revealed", "tb_orders", "tb_watch", "tb_hands", "tb_talk", "tb_vote", "tb_verdict"];
const END_PHASES = ["ended", "tb_end"];
const minutesSince = (ms: number) => Math.round(secondsSince(ms) / 6) / 10;

function useAnalytics(view: View) {
  const { phase, round, id, focus } = view.room;
  const story = phase.startsWith("tb_") ? "station" : phase === "join" || phase === "browse" ? null : (view.room.story ?? STORIES[focus]?.key ?? null);
  const players = view.players.length;
  const last = useRef<{ phase: string; round: number; focus: number; story: string | null } | null>(null);
  const opened = useRef<Set<string>>(new Set());
  // When each stage began, for durations; how much the group browsed; and how many games this room has played.
  const since = useRef({ room: 0, phase: 0, setup: 0, game: 0, viewed: new Set<string>(), games: 0, stories: new Set<string>() });
  useEffect(() => {
    since.current.room = since.current.phase = Date.now();
  }, []);
  const taskDeadline = useRef<number | null>(null);
  const live = useRef({ phase, round, players, id, story });
  useEffect(() => {
    live.current = { phase, round, players, id, story };
  });

  useEffect(() => {
    const t = since.current;
    for (const p of view.pairs ?? []) {
      const k = `${round}:${p.idx}`;
      if (phase === "tasks" && p.solved && !opened.current.has(k)) {
        opened.current.add(k);
        track("marlowe_lock_opened", { room_id: id, ...storyProps("marlowe"), round, lock_type: p.lock_type, tries: p.tries, pair_size: p.members.length, players, seconds: secondsSince(t.phase) });
      }
    }
    if (phase === "tasks" && view.room.deadline) taskDeadline.current = new Date(view.room.deadline).getTime();

    const prev = last.current;
    last.current = { phase, round, focus, story };
    if (!prev) return;
    const base = { room_id: id, round, players };
    // Swiping in the story browser: which stories catch the group's eye (Coming soon ones too).
    if (phase === "browse" && (prev.phase !== "browse" || prev.focus !== focus)) {
      const s = STORIES[focus];
      t.viewed.add(s?.key ?? String(focus));
      track("story_viewed", { room_id: id, players, ...storyProps(s?.key), playable: Boolean(s?.open), position: focus });
    }
    if (prev.phase === phase && prev.round === round) return;
    const stageSecs = secondsSince(t.phase);
    t.phase = Date.now();

    // ---------- game-wide (every story) ----------
    if (prev.phase === "join" && phase === "browse") track("lobby_completed", { ...base, lobby_seconds: secondsSince(t.room) });
    if (END_PHASES.includes(prev.phase)) {
      track("replay_chosen", { ...base, ...storyProps(prev.story), choice: phase === "browse" ? "another_story" : "same_story", games_played: t.games });
      if (phase === "browse") t.viewed = new Set([STORIES[focus]?.key ?? ""]);
      else t.setup = Date.now(); // same story again: setting up starts now
    }
    if (phase === "lobby" || phase === "tb_brief") {
      t.setup = Date.now();
      track("story_entered", { ...base, ...storyProps(story), browse_seconds: prev.phase === "browse" ? stageSecs : 0, stories_viewed: t.viewed.size });
      t.viewed = new Set();
    }
    if (PLAY_PHASES.includes(phase) && !t.game) {
      t.game = Date.now();
      t.games++;
      t.stories.add(story ?? "");
      opened.current.clear();
      track("game_started", {
        ...base,
        ...storyProps(story),
        has_traitor: phase.startsWith("tb_") ? Boolean(view.tb?.saboteur_mode) : true,
        setup_seconds: t.setup ? secondsSince(t.setup) : null, // story entered (or replay) to roles dealt: onboarding, portraits, questions
        game_number: t.games, // 1 = this room's first game, 2+ = played again
        stories_played: t.stories.size,
      });
    }
    if (END_PHASES.includes(phase)) {
      const outcome = phase === "ended" ? view.outcome : view.tb?.outcome;
      track("game_ended", {
        ...base,
        ...storyProps(story),
        outcome: outcome ?? null, // the story's own words: detectives/murderer, crew/saboteur
        winner: winnerOf(outcome), // the same words for every story: group or traitor
        has_traitor: phase === "ended" ? true : Boolean(view.tb?.saboteur_mode),
        rounds: round,
        minutes: t.game ? minutesSince(t.game) : null,
        game_number: t.games,
      });
    }

    // ---------- Murder at Marlowe Manor ----------
    const marlowe = { ...base, ...storyProps("marlowe") };
    if (phase === "tasks") track("marlowe_round_started", { ...marlowe, pairs: view.pairs?.length ?? 0 });
    if (prev.phase === "tasks" && (phase === "quiet" || phase === "discuss")) {
      const pairs = view.pairs ?? [];
      track("marlowe_round_ended", {
        ...marlowe,
        locks_opened: pairs.filter((p) => p.solved).length,
        locks_total: pairs.length,
        timed_out: taskDeadline.current !== null && Date.now() >= taskDeadline.current - 1500,
        seconds: stageSecs,
        murderer_notes: view.found?.filter((f) => f.round === round && f.murderer).length ?? 0,
        death: Boolean(view.report),
        meeting: phase === "discuss",
      });
    }
    if (phase === "revealed") {
      const counts = view.result?.counts ?? [];
      track("marlowe_vote_revealed", {
        ...marlowe,
        ejected: Boolean(view.result?.ejected),
        was_murderer: Boolean(view.result?.was_murderer),
        tie: Boolean(view.result?.tie),
        votes_cast: counts.reduce((n, c) => n + c.n, 0),
      });
    }
    if (phase === "ended") {
      track("marlowe_game_ended", {
        ...marlowe,
        outcome: view.outcome ?? null,
        winner: winnerOf(view.outcome),
        rounds: round,
        minutes: t.game ? minutesSince(t.game) : null,
        locks_opened: opened.current.size,
        survivors: alive(view).length,
      });
    }
    if (END_PHASES.includes(phase)) t.game = 0; // between games now
  });

  // The TV is closed or reloaded with a group still in the room.
  const abandon = useCallback((how: "closed" | "new_room") => {
    const { phase: at, round: r, players: n, id: roomId, story: s } = live.current;
    if (END_PHASES.includes(at) || n === 0) return;
    const t = since.current;
    track(
      "game_abandoned",
      { room_id: roomId, ...storyProps(s), round: r, players: n, phase: at, how, in_game: t.game > 0, games_played: t.games, minutes: minutesSince(t.game || t.room) },
      true,
    );
  }, []);
  useEffect(() => {
    const onLeave = () => abandon("closed");
    addEventListener("pagehide", onLeave);
    return () => removeEventListener("pagehide", onLeave);
  }, [abandon]);
  return abandon;
}

// ---------- screens ----------

type ScreenProps = { view: View; busy: boolean; onNext: () => void };

// Where phones join: the same site the TV is on (the live site, a branch preview, or the project under a
// new name), so phones always run the same code as the TV. A preview's QR code used to send phones to the
// live site, where a branch's phone screens (e.g. Marlowe Manor's practice round) don't exist yet.
// On localhost phones can't reach the laptop, so NEXT_PUBLIC_SITE_URL (e.g. the laptop's network
// address) or the live site is used instead.
const FALLBACK_SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://the-gatheringg.vercel.app").replace(/\/$/, "");
function siteUrl(): string {
  if (typeof window === "undefined") return FALLBACK_SITE;
  const { origin, hostname } = window.location;
  return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(hostname) ? FALLBACK_SITE : origin;
}
// The "or go to" address, split before its first dot so a long Vercel name wraps onto two lines inside the card.
function joinAt(site: string): [string, string] {
  const host = site.replace(/^https?:\/\//, "");
  const dot = host.indexOf(".");
  return dot < 0 ? [host, ""] : [host.slice(0, dot), host.slice(dot)];
}

// The Gathering's lobby: scan the QR code (or go to the address) and type the code.
// Each guest arrives as the portrait drawn on their phone.
function Join({ view, busy, onGo }: { view: View; busy: boolean; onGo: () => void }) {
  const site = siteUrl();
  const url = `${site}/play/${view.room.code}`;
  const at = joinAt(site);
  const joined = view.players.filter((p) => p.joined);
  const n = joined.length;
  return (
    <div className="lobby2">
      <div className="title-plate pp">
        <h1>THE GATHERING</h1>
        <p>How well do you know your friends?</p>
      </div>
      <div className="lobby2-row">
        <div className="lobby2-left">
          <h2 className="shell-h">Grab your phone. Everyone in?</h2>
          <p className="shell-p">Join with the code, then we&apos;ll vote on which world to visit tonight.</p>
          <div className="guests">
            {joined.map((p, i) =>
              p.portrait_url ? (
                <figure key={p.id} className="guest" style={{ "--pc": colorOf(view, p.id), animationDelay: `${i * 0.05}s` } as CSSProperties}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.portrait_url} alt="" />
                  <figcaption><span>{p.name}</span></figcaption>
                </figure>
              ) : (
                <Tag key={p.id} view={view} player={p} style={{ animationDelay: `${i * 0.05}s` }} />
              ),
            )}
            {Array.from({ length: Math.max(0, 6 - n) }, (_, i) => (
              <span key={i} className="guest-open">
                Open seat
              </span>
            ))}
          </div>
          <div className="lobby-go">
            <button className="btn" disabled={busy || n < 3} onClick={onGo}>
              We&apos;re in
            </button>
            {n < 3 && <span>{n} of 6 · 3 needed to start</span>}
          </div>
        </div>
        <div className="join-card pp">
          <span className="lbl">Scan to join</span>
          <QRCodeSVG className="qr-svg" value={url} size={240} marginSize={2} bgColor="#ffffff" fgColor="#111113" title={`Scan to join: ${url}`} />
          <span className="url">
            or go to <b>{at[0]}<wbr />{at[1]}/join</b>
          </span>
          <p className="bigcode">{view.room.code}</p>
        </div>
      </div>
    </div>
  );
}

// Title words rise in one at a time.
function Words({ text }: { text: string }) {
  return (
    <>
      {text.split(" ").map((w, i) => (
        <span key={i}>
          <span className="w" style={{ animationDelay: `calc(var(--t) + ${(0.42 + i * 0.075).toFixed(3)}s)` }}>
            {w}
          </span>{" "}
        </span>
      ))}
    </>
  );
}

// The story browser: the story on screen fills the TV; the others wait in a strip.
// Anyone can swipe on their phone (or use the arrows here) and every screen follows.
function Browse({ view, busy, onGo, onEnter }: { view: View; busy: boolean; onGo: (to: number, dir: number) => void; onEnter: () => void }) {
  const { focus, focus_dir: dir, focus_at } = view.room;
  const st = STORIES[focus] ?? STORIES[0];
  // Remember the story that was showing, so it can slide away under the new one.
  const [shown, setShown] = useState<{ cur: number; prev: number | null }>({ cur: focus, prev: null });
  if (shown.cur !== focus) setShown({ cur: focus, prev: shown.cur });
  const fresh = ageOf(focus_at) < 1400;
  const side = shown.prev === null ? "first" : dir > 0 ? "r" : "l";
  const prev = fresh && shown.prev !== null ? STORIES[shown.prev] : null;
  const t = since(focus_at);
  // Load every story's picture up front, so a swipe never waits on one.
  useEffect(() => {
    for (const s of STORIES) if (s.bg) new Image().src = s.bg;
  }, []);
  // Each change mounts fresh layers (keyed by when it happened), so every swipe plays the crossfade.
  const bg = (s: (typeof STORIES)[number], cls: string, key: string) =>
    s.coming ? (
      <div key={key} className={`story-bg ${cls} coming`} />
    ) : (
      <div key={key} className={`story-bg ${cls}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={s.bg} alt="" />
      </div>
    );
  return (
    <>
      <div className="story-bgs" style={{ "--t": t, "--dir": dir, "--hue": st.hue } as CSSProperties}>
        {prev && bg(prev, "prev", `p${shown.prev}:${focus_at}`)}
        {bg(st, `cur ${side}`, `c${focus}:${focus_at}`)}
        <i className="story-shade" />
      </div>
      <div className="here">
        {view.players.map((p) => (
          <Tag key={p.id} view={view} player={p} />
        ))}
      </div>
      <div className="story-ui" style={{ "--t": t, "--dir": dir, "--hue": st.hue, "--sink": st.ink } as CSSProperties}>
        <div className="story-info" key={`${focus}:${focus_at}`}>
          <span className="s-tag">{st.tag}</span>
          <h2 className="s-title">
            <Words text={st.title} />
          </h2>
          <p className="s-desc">{st.desc}</p>
          {st.chips.length > 0 && (
            <div className="chips">
              {st.chips.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>
          )}
          {!st.coming && (
            <button className="btn" disabled={busy || !st.open} onClick={onEnter}>
              {st.open ? "Enter this story" : "Coming soon"}
            </button>
          )}
        </div>
        <div className="story-foot">
          <div className="strip">
            {STORIES.map((s, i) => (
              <button
                key={s.key}
                className={`thumb${i === focus ? " on" : ""}${s.coming ? " coming" : ""}`}
                style={{ "--hue": s.hue } as CSSProperties}
                aria-label={s.title}
                aria-pressed={i === focus}
                onClick={() => i !== focus && onGo(i, i > focus ? 1 : -1)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {!s.coming && <img src={s.thumb} alt="" />}
                <span>{s.short}</span>
              </button>
            ))}
          </div>
          <div className="browse-hint">
            <button aria-label="Previous story" onClick={() => onGo(focus - 1, -1)}>
              ‹
            </button>
            <button aria-label="Next story" onClick={() => onGo(focus + 1, 1)}>
              ›
            </button>
            <span>Swipe on any phone to browse</span>
          </div>
        </div>
      </div>
    </>
  );
}

// Marlowe Manor's "look at your phone" tag, bottom left: who should be on their phone, and what for
// (lib/gathering/focus.ts). Everyone else watches the TV. Hidden while the guest book and intro play,
// and the murderer's secret moves are never shown.
function PhoneCue({ view }: { view: View }) {
  const who = view.players.filter((p) => marloweFocus(view, p.id));
  const what = PHONE_FOR[view.room.phase];
  if (!who.length || !what) return null;
  const label = who.length === view.players.length ? "Everyone" : names(who.map((p) => p.name ?? "Someone"));
  return (
    <div className="m-focus" key={`${view.room.phase}:${view.room.round}:${who.map((p) => p.id).join()}`} role="status">
      <span className="phicon" />
      <span>
        <b>Look at your phone</b>
        <br />
        {label}
        <small className="m-focus-what">{what}</small>
      </span>
    </div>
  );
}

// Stepping into Marlowe Manor: what's going on, in four beats. Phones show "Eyes on the TV" meanwhile.
// Short words for each card (on screen only: the narrator's recorded lines are unchanged).
const INTRO_TICK = [
  "Lord Fenwick's birthday dinner. The road has flooded, so nobody leaves before dawn.",
  "Lord Fenwick is dead. One of you killed him. Your role comes to your phone, in secret.",
  "Answer 3 questions on your phone. Your answers become notes around the house. The murderer's are the clues.",
  "Each hour, pairs open a lock and read a torn note. Then everyone talks and votes.",
];
// The intro, laid out like Trapped Below's briefing: the card's words and progress on the left, a
// scene from the game on the right, the narrator's captions along the bottom, Skip on the phones.
function Intro({ view, beat, onSkip, onNext }: { view: View; beat: number; onSkip: () => void; onNext: () => void }) {
  const b = INTRO[beat];
  const skips = (view.mskip ?? []).length;
  return (
    <>
      <span className="eyebrow">
        How to play · {beat + 1} of {INTRO.length}
      </span>
      <div className="mm-brief">
      <div className="mm-onb">
        <div className="mm-beat" key={b.id}>
          <span className="intro-kicker">{b.eyebrow}</span>
          <p className="chapter">{b.title}</p>
          <p className="mm-tick">{INTRO_TICK[beat]}</p>
          <ol className="mm-progress" aria-label="How to play">
            {INTRO.map((x, i) => (
              <li key={x.id} className={i < beat ? "done" : i === beat ? "cur" : ""} title={x.title} />
            ))}
            <li className="then">Then: three questions</li>
          </ol>
          <div className="row">
            <button className="btn quiet" onClick={onNext}>
              {beat === INTRO.length - 1 ? "Done" : "Next ›"}
            </button>
            <button className="btn quiet" onClick={onSkip} hidden>
              Skip intro
            </button>
          </div>
        </div>
        <div className="mm-stage">
          <ManorScene view={view} beat={beat} key={b.id} />
        </div>
      </div>
      <p className="mm-note">{skips ? `${skips} of ${view.players.length} want to skip. Everyone has to tap it.` : "Played before? Everyone taps Skip on their phone."}</p>
      <div className="mm-caption">
        <span className="lbl">Narrator</span>
        <Line id={b.id} />
      </div>
      </div>
    </>
  );
}

// Inside Marlowe Manor: everyone answers three questions, with the portrait they joined with.
function Lobby({ view, busy, onStart }: { view: View; busy: boolean; onStart: () => void }) {
  const waiting = view.players.filter((p) => !p.answered);
  const ready = view.players.length >= 3 && waiting.length === 0;
  return (
    <div className="lobby-grid">
      <div>
        <span className="eyebrow">Detectives ({view.players.length})</span>
        <div className="avatars">
          {view.players.map((p) => (
            <Avatar key={p.id} view={view} player={p} size="md" extra={p.answered ? "done" : "waiting"} />
          ))}
        </div>
      </div>
      <div className="panel">
        <span className="tone">Murder mystery · 3–6 players · 20–30 min</span>
        <span className="t">{TITLE}</span>
        <p>Lord Fenwick invites you to his birthday dinner at Marlowe Manor. He likes to know his guests, so he has three questions for you.</p>
        <span className="tone ink">What to do</span>
        <p>Answer three questions on your phone. Your answers get hidden around the house, and one of you will be the murderer.</p>
        <p className="hint">First time here? Your phone has a short practice round first. Played before? Skip it.</p>
        <div className="row">
          <button className="btn" disabled={!ready || busy} onClick={onStart}>
            Start the night
          </button>
          {waiting.length > 0 && <span className="hint">Waiting for {names(waiting.map((p) => p.name ?? "someone"))}.</span>}
        </div>
      </div>
    </div>
  );
}

function Roles({ view }: { view: View }) {
  return (
    <>
      <span className="eyebrow">The night of the murder</span>
      <div className="tv-grid">
        <div>
          <p className="chapter">{TITLE}</p>
          <Line id="prologue" />
        </div>
        <div>
          <p className="todo">
            <b>Look at your phone.</b> Shield the screen, read your secret role, then tap “Got it”.
          </p>
          <div className="avatars">
            {view.players.map((p) => (
              <Avatar key={p.id} view={view} player={p} size="md" extra={p.ready ? "done" : "waiting"} />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

function Tasks({ view, busy, onNext }: ScreenProps) {
  const c = chapterOf(view.room.round);
  const pairs = view.pairs ?? [];
  const opened = pairs.filter((p) => p.solved).length;
  return (
    <>
      <span className="eyebrow">
        Round {view.room.round} · {c.time}
      </span>
      <div className="tv-grid">
        <div>
          <p className="chapter">{c.title}</p>
          <Line id={`round-${Math.min(view.room.round, 6)}`} />
          <p className="todo">
            <b>What to do:</b> go to your room with your partner. Open the lock together, then bring the note to the meeting.
          </p>
          <span className="muted">
            {opened} of {pairs.length} locks opened. The meeting starts when time runs out.
          </span>
          <div className="learned">
            {pairs.map((pr) => {
              const who = names(pr.members.map((m) => nameOf(view, m)));
              return (
                <div className="item" key={pr.idx}>
                  <span className="who">
                    {pr.members.map((m) => <Avatar key={m} view={view} player={playerOf(view, m)} size="xs" />)}
                  </span>
                  <b>{roomName(pr.room)}</b> · {names(pr.members.map((m) => nameOf(view, m) + (playerOf(view, m)?.dead ? " (ghost)" : "")))}
                  <span className="beat">
                    {who} {BEATS[pr.room]}…
                  </span>
                  <span className="q">
                    {pr.solved
                      ? "Opened"
                      : `Locked: ${LOCK_NAME[pr.lock_type]}${pr.tries ? ` · ${pr.tries} failed ${pr.tries === 1 ? "try" : "tries"}` : ""}`}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="row">
            <button className="btn" disabled={busy} onClick={onNext}>
              Call the meeting
            </button>
          </div>
        </div>
        <div>
          <HousePlan view={view} />
        </div>
      </div>
    </>
  );
}

function ReportLine({ view }: { view: View }) {
  const r = view.report;
  if (!r) return null;
  return (
    <p className="report">
      {nameOf(view, r.victim)} was found dead in the {roomName(r.room)}. Last seen with {names(r.last_seen.map((m) => nameOf(view, m)))}.
    </p>
  );
}

function FoundCards({ view, round, reveal = false }: { view: View; round: number | null; reveal?: boolean }) {
  const items = (view.found ?? []).filter((f) => round === null || f.round === round);
  if (!items.length) return <p className="muted">No notes found.</p>;
  return (
    <div className="proofs">
      {items.map((f, i) => (
        <div className="note" key={i}>
          <Art name="clue-letter" className="corner" />
          <span className="lbl">
            {f.murderer ? "The murderer's note" : "An innocent note"} · {roomName(f.room)} · found by {names(f.found_by.map((m) => nameOf(view, m)))}
          </span>
          <span>{noteText(f)}</span>
          {reveal && f.owner && (
            <span className="from">{f.forged ? `A fake, forged by ${nameOf(view, f.owner)}` : `It was ${nameOf(view, f.owner)}'s`}</span>
          )}
        </div>
      ))}
    </div>
  );
}

function FoundThisRound({ view }: { view: View }) {
  const stuck = view.stuck ?? [];
  return (
    <>
      <span className="eyebrow">Notes found this round</span>
      <FoundCards view={view} round={view.room.round} />
      {stuck.length > 0 && <p className="muted">Still locked: {names(stuck.map(roomName))}. Those notes stay hidden.</p>}
    </>
  );
}

function Quiet({ view, busy, onNext }: ScreenProps) {
  return (
    <>
      <span className="eyebrow">Round {view.room.round} · The search goes on</span>
      <div className="tv-grid">
        <div>
          <p className="chapter">No murderer&apos;s notes tonight</p>
          <Line id="quiet" />
          <p className="todo">
            <b>No vote this round.</b> Keep searching.
          </p>
          <div className="row">
            <button className="btn" disabled={busy} onClick={onNext}>
              Next round
            </button>
          </div>
        </div>
        <div>
          <FoundThisRound view={view} />
        </div>
      </div>
    </>
  );
}

function Discuss({ view, busy, onNext }: ScreenProps) {
  const c = clues(view);
  const fresh = c.some((f) => f.round === view.room.round);
  const t = since(view.room.phase_at);
  return (
    <>
      <span className="eyebrow">Round {view.room.round} · The Grand Hall</span>
      {view.report ? <Line id="scream" /> : <Line id="gather" />}
      <ReportLine view={view} />
      <p className="chapter">Who do you think this describes?</p>
      <div className="tv-grid">
        <div>
          {c.length ? (
            <>
              <div className="proofs">
                {c.map((f, i) => {
                  const inner = (
                    <>
                      <Art name="clue-letter" className="corner" />
                      <span className="lbl">
                        The murderer&apos;s note · {f.round === view.room.round ? "found tonight" : `round ${f.round}`} · {roomName(f.room)}
                      </span>
                      <q>{noteText(f)}</q>
                    </>
                  );
                  // The two torn halves slide together, then sit as one note.
                  return (
                    <div className="note big-note torn" style={{ "--t": t } as CSSProperties} key={i}>
                      <div className="half l">{inner}</div>
                      <div className="half r" aria-hidden="true">
                        {inner}
                      </div>
                    </div>
                  );
                })}
              </div>
              {!fresh && <p className="muted">No new murderer&apos;s notes this round. Here&apos;s what you have.</p>}
            </>
          ) : (
            <Line id="no-clues" />
          )}
        </div>
        <div>
          <p className="todo">
            <b>Talk it through.</b> Who does it sound like? If it sounds like you, say why it isn&apos;t.
          </p>
          <span className="muted">Voting opens when time runs out.</span>
          <div className="row">
            <button className="btn" disabled={busy} onClick={onNext}>
              Start the vote
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function Meeting({ view, busy, onNext }: ScreenProps) {
  const voters = alive(view);
  return (
    <>
      <span className="eyebrow">Round {view.room.round} · The Grand Hall</span>
      <ReportLine view={view} />
      <Line id="meeting" />
      <div className="tv-grid">
        <div>
          <FoundThisRound view={view} />
        </div>
        <div>
          <p className="prompt-line">{MEET_PROMPTS[(view.room.round - 1) % MEET_PROMPTS.length]}</p>
          <span className="muted">
            {voters.filter((p) => p.voted).length} of {voters.length} have voted.
          </span>
          <div className="avatars">
            {voters.map((p) => (
              <Avatar key={p.id} view={view} player={p} extra={p.voted ? "done" : "waiting"} />
            ))}
          </div>
          <div className="row">
            <button className="btn" disabled={busy} onClick={onNext}>
              Reveal the vote
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// The vote board: every suspect with a tally mark per vote, landing one at a time.
function Tally({ view, busy, onNext }: ScreenProps) {
  const r = view.result;
  if (!r) return null;
  const n = (k: string) => r.counts.find((x) => x.k === k)?.n ?? 0;
  const t = since(view.room.phase_at);
  let order = 0;
  const marks = (k: string) =>
    Array.from({ length: n(k) }, (_, i) => (
      <i key={i} style={{ animationDelay: `calc(${t} + ${(0.6 + 0.45 * order++).toFixed(2)}s)` }}>
        /
      </i>
    ));
  const rows = alive(view).map((p) => (
    <div className="tally-row" key={p.id}>
      <Avatar view={view} player={p} size="xs" />
      <b>{p.name}</b>
      <span className="marks">{marks(p.id)}</span>
    </div>
  ));
  const skip = n("skip") ? (
    <div className="tally-row">
      <b>Skip</b>
      <span className="marks">{marks("skip")}</span>
    </div>
  ) : null;
  const after = { animationDelay: `calc(${t} + ${(1.4 + 0.45 * order).toFixed(2)}s)` };
  const ej = r.ejected;
  return (
    <>
      <span className="eyebrow">Round {view.room.round} · The votes are in</span>
      <div className="tally panel">
        <p className="t">Who is the murderer?</p>
        {rows}
        {skip}
      </div>
      <div className="tally-after">
        <p className="big" style={after}>
          {ej ? `Most votes: ${nameOf(view, ej)}.` : r.tie ? "It's a tie." : "Most people skipped."}
        </p>
        <div className="row end" style={after}>
          <button className="btn" disabled={busy} onClick={onNext}>
            {ej ? "Reveal the verdict" : "Continue"}
          </button>
        </div>
      </div>
    </>
  );
}

function Revealed({ view, busy, onNext }: ScreenProps) {
  const r = view.result;
  const ej = r?.ejected ?? null;
  const caught = Boolean(r?.was_murderer);
  const said = ej ? (caught ? "verdict-murderer" : "verdict-innocent") : "verdict-none";
  const name = nameOf(view, ej);
  return (
    <>
      <span className="eyebrow">Round {view.room.round} · The vote</span>
      <Line id={said} />
      <div className="tv-grid">
        <div>
          {ej ? (
            <>
              <Avatar view={view} player={playerOf(view, ej)} size="lg" extra={caught ? "caught" : ""} />
              <p className="big">{name} has been voted out.</p>
              <p className={`big ${caught ? "win" : "lose"}`}>
                {name} {caught ? "WAS the murderer." : "was not the murderer."}
              </p>
              {!caught && <p className="muted">{name} is now a ghost: they can still open locks, but can&apos;t vote.</p>}
            </>
          ) : (
            <p className="big">{r?.tie ? "It's a tie." : "The group skipped."} Nobody was voted out.</p>
          )}
        </div>
        <div />
      </div>
      <div className="row end">
        <button className="btn" disabled={busy} onClick={onNext}>
          {caught ? "See the ending" : "Next round"}
        </button>
      </div>
    </>
  );
}

function Ended({ view, busy, onReplay, onAnother, feedbackUrl }: { view: View; busy: boolean; onReplay: () => void; onAnother: () => void; feedbackUrl: string | null }) {
  const won = view.outcome === "detectives";
  const said = won ? "end-detectives" : "end-murderer";
  const m = nameOf(view, view.murderer);
  return (
    <>
      <span className="eyebrow">The end of {TITLE}</span>
      <Line id={said} />
      <div className="tv-grid">
        <div>
          <p className={`big ${won ? "win" : "lose"}`} style={{ fontSize: "clamp(1.8rem,4vw,2.8rem)" }}>
            {won ? "The detectives win" : "The murderer wins"}
          </p>
          <p className="muted">{view.reason}</p>
          <Avatar view={view} player={playerOf(view, view.murderer)} size="lg" extra="caught" />
          <p className="big">The murderer was {m}.</p>
          {view.lost_forgery && (
            <p className="muted">
              {m} also forged a note that nobody found: “{view.lost_forgery}”
            </p>
          )}
          <p style={{ color: "var(--paper)", fontWeight: 700, fontSize: "1.15rem" }}>{m}, tell the story behind one of your notes.</p>
        </div>
        <div>
          <span className="eyebrow">Every note, and whose it was</span>
          <FoundCards view={view} round={null} reveal />
        </div>
      </div>
      <div className="row">
        <button className="btn" disabled={busy} onClick={onReplay}>
          Play again
        </button>
        <button className="btn ghost" disabled={busy} onClick={onAnother}>
          Choose another story
        </button>
        {feedbackUrl && (
          <a className="tool" href={feedbackUrl} target="_blank" rel="noopener noreferrer" onClick={() => track("feedback_clicked", { room_id: view.room.id, ...storyProps("marlowe"), outcome: view.outcome, winner: winnerOf(view.outcome) })}>
            Give feedback
          </a>
        )}
      </div>
    </>
  );
}


// ---------- the intro's scenes ----------
// One scene per card of the intro, made from the game's own pieces (portraits, the role envelope,
// the floor plan, a lock, a torn note, the vote), playing out while the narrator reads the card.
function useSceneClock() {
  const [t0] = useState(() => Date.now());
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT((Date.now() - t0) / 1000), 200);
    return () => clearInterval(id);
  }, [t0]);
  return t;
}

function MiniPhone({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="mm-phone">
      <div className="screen">{children}</div>
      {label && <span className="mm-plabel">{label}</span>}
    </div>
  );
}

function ManorScene({ view, beat }: { view: View; beat: number }) {
  // While the narrator reads this card, the scene follows his place in the recording.
  const clock = useSceneClock();
  const t = useLineTime(INTRO[beat].id, clock);
  const guests = view.players.filter((p) => p.joined);
  if (beat === 0) {
    return (
      <div className="mm-scene storm">
        <div className="mm-bg" style={{ backgroundImage: "url(/figma/bg-title-hallway.jpg)" }} />
        <i className="mm-rain" />
        <i className={`mm-flash${Math.floor(t * 10) % 34 < 2 ? " on" : ""}`} />
        <div className="mm-arrive">
          {guests.map((p, i) => (
            <div key={p.id} className={`mm-guest${t >= 0.9 + i * 0.35 ? " in" : ""}`}>
              <Avatar view={view} player={p} size="md" label={p.name ?? ""} />
            </div>
          ))}
        </div>
        <div className={`mm-tag${t >= 4.45 ? " in" : ""}`}>
          <b>Road flooded</b>
          <span>Nobody leaves before dawn</span>
        </div>
      </div>
    );
  }
  if (beat === 1) {
    const dark = t >= 0.3 && t < 1.1;
    const flicker = t < 0.3 && Math.floor(t * 12) % 2 === 0;
    const roles = guests.slice(0, 4);
    return (
      <div className="mm-scene dark">
        <div className="mm-bg" style={{ backgroundImage: "url(/figma/bg-vote-dining.jpg)" }} />
        <i className={`mm-black${dark ? " on" : flicker ? " half" : ""}`} />
        {t >= 2.8 && t < 5 && (
          <div className="mm-trifle pop">
            <KnifeSvg />
            <span>Lord Fenwick, face-down in the trifle.</span>
          </div>
        )}
        {t >= 5 && (
          <div className="mm-roles">
            {roles.map((p, i) => {
              const killer = i === roles.length - 1;
              const open = killer ? t >= 5.55 : t >= 5.1 + i * 0.12;
              return (
                <div key={p.id} className={`mm-role${open ? " open" : ""}${killer ? " killer" : ""}`}>
                  {open ? (
                    <div className="splash pop">
                      {killer ? (
                        <div className="memory-art knife">
                          <KnifeSvg />
                        </div>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="memory-art" src="/figma/sketch-candle.jpg" alt="" />
                      )}
                      <b>{killer ? "Murderer" : "Detective"}</b>
                    </div>
                  ) : (
                    <div className="envelope">
                      <i className="env-back" />
                      <i className="env-flap" />
                      <i className="env-front" />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="env-seal" src="/figma/seal.png" alt="" />
                    </div>
                  )}
                  <small>{killer ? "One phone, in secret" : "Every other phone"}</small>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }
  if (beat === 2) {
    const answer = "Pigeons";
    const typed = answer.slice(0, Math.max(0, Math.floor((t - 0.9) * 5)));
    // Notes land around the house; the murderer's are marked as clues.
    const notes: [RoomKey, boolean][] = [["library", false], ["study", true], ["ballroom", false], ["dining", false], ["kitchen", true], ["billiards", false], ["conservatory", false], ["cellar", false]];
    return (
      <div className="mm-scene paper">
        <div className="mm-split">
          <MiniPhone label="Your phone">
            <span className="p-eyebrow">Question 1 of 3</span>
            <h2>What&apos;s your most irrational fear?</h2>
            <div className="mm-answer">
              {typed}
              <i className="mm-caret" />
            </div>
            <span className={`mm-pbtn${t >= 2.4 ? " press" : ""}`}>{t >= 2.6 ? "Saved ✓" : "Next"}</span>
          </MiniPhone>
          <div className="mm-plan">
            <HousePlan view={{ ...view, pairs: [] } as View} />
            {notes.map(([room, killer], i) => {
              const [x, y, w, h] = PLAN[room];
              const shown = t >= 4.16 + i * 0.18;
              return (
                <span
                  key={room}
                  className={`mm-note${shown ? " in" : ""}${killer && t >= 6.69 ? " clue" : ""}`}
                  style={{ left: `${((x + w / 2) / 620) * 100}%`, top: `${((y + h / 2 + 10) / 470) * 100}%` }}
                >
                  {killer && t >= 6.69 ? "clue" : "note"}
                </span>
              );
            })}
          </div>
        </div>
        <p className={`mm-cap${t >= 7.28 ? " in" : ""}`}>Every answer is a note in the house. The murderer&apos;s notes are the clues.</p>
      </div>
    );
  }
  // Beat 4: a pair opens a lock, reads the torn note, then everyone votes.
  const step = t < 1.44 ? 0 : t < 3.57 ? 1 : 2;
  const pairs = guests.length >= 2 ? [{ idx: 0, members: guests.slice(0, 2).map((p) => p.id), room: "billiards" as RoomKey, lock_type: "fuse", solved: false, tries: 0 }, ...(guests.length >= 4 ? [{ idx: 1, members: guests.slice(2, 4).map((p) => p.id), room: "library" as RoomKey, lock_type: "sketch", solved: false, tries: 0 }] : [])] : [];
  const suspect = guests[guests.length - 1];
  const votes = Math.min(guests.length - 1, Math.max(0, Math.floor((t - 5.58) / 0.25) + 1));
  return (
    <div className="mm-scene paper">
      <ol className="mm-steps">
        {["Open a lock", "Read the note", "Vote"].map((x, i) => (
          <li key={x} className={i === step ? "cur" : i < step ? "done" : ""}>
            {x}
          </li>
        ))}
      </ol>
      {step === 0 && (
        <div className="mm-plan wide pop">
          <HousePlan view={{ ...view, pairs } as unknown as View} />
          <span className="mm-hour">10 pm · pairs to their rooms</span>
        </div>
      )}
      {step === 1 && (
        <div className="mm-split pop">
          <MiniPhone label={`${guests[0]?.name ?? "You"} · Billiard Room`}>
            <span className="where">Fuse box · with {guests[1]?.name ?? "your partner"}</span>
            <div className="wires">
              {(["blue", "black", "red", "black"] as const).map((c, k) => (
                <div key={k} className={`wire${t >= 1.9 && k === 0 ? " mm-cut" : ""}`}>
                  <b>{k + 1}</b>
                  <i style={{ background: WIRE_HEX[c] }} />
                  <span>{c}</span>
                  <span>{t >= 1.9 && k === 0 ? "Cut ✓" : "Cut"}</span>
                </div>
              ))}
            </div>
          </MiniPhone>
          <div className={`mm-torn${t >= 2.3 ? " in" : ""}`}>
            <span className="p-eyebrow">Behind the lock: a torn note</span>
            <div className="mm-halves">
              <q className="l">…the murderer&apos;s biggest fear is: “Pige</q>
              <q className="r">ons”</q>
            </div>
            <small>Each partner sees half. Put them together.</small>
          </div>
        </div>
      )}
      {step === 2 && (
        <div className="mm-vote pop">
          <q className="vote-clue">The murderer&apos;s biggest fear: “Pigeons”</q>
          <div className="mm-picks">
            {guests.map((p) => (
              <div key={p.id} className={`mm-pick${p.id === suspect?.id && votes > 0 ? " hot" : ""}`}>
                {t >= 4.08 && t < 5.58 && <span className="mm-talk">…</span>}
                <Avatar view={view} player={p} size="md" label={p.name ?? ""} />
                <span className="mm-marks">{p.id === suspect?.id && t >= 5.58 ? "|".repeat(votes) : ""}</span>
                {p.id === suspect?.id && t >= 6.66 && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="mm-stamp" src="/figma/stamp-x.png" alt="" />
                )}
              </div>
            ))}
          </div>
          <small>Everyone votes on their phone. Catch the murderer before dawn.</small>
        </div>
      )}
    </div>
  );
}
