// Marlowe Manor's onboarding, in order:
// 1. A short intro on the TV ("what's going on"), as soon as the story is entered. Phones say
//    "Eyes on the TV"; everyone tapping Skip on their phone skips it (intro_skip, rooms.mskip).
// 2. A practice round on each phone for players who haven't played before (practice.tsx).
// 3. Each player confirms who they are by signing Lord Fenwick's visitors' book on their phone
//    (book_sign), then answers three questions. As each player finishes, the TV's quill writes their
//    signature into the open guest book (app/host/guestbook.tsx).
// 4. When the host taps "Start the night", the book shuts and is sealed on the TV, then the roles.
//
// The intro runs on a fixed timetable from the moment the story was entered (rooms.phase_at), so
// the TV and every phone agree on when it ends without talking to each other. Before the database
// has book_sign (an older migration), nobody signs and the TV writes each name in a handwriting font.

// The TV's flash and title on entering the story, before the intro starts.
export const ENTER_MS = 3300;
// The book shutting and being sealed on the TV after "Start the night", before the roles.
export const BOOK_CLOSE_MS = 7200;

type Timed = { room: { phase_at: string } };

// When the intro starts (ms since the epoch, server clock).
export function introStart(view: Timed): number {
  return new Date(view.room.phase_at).getTime() + ENTER_MS;
}

export type IntroBeat = { id: string; eyebrow: string; title: string; text: string; art: string; secs: number };

// Four beats, 42 seconds in all. The narrator reads each `text` (NARRATION in content.ts). Each beat
// lasts its recording (public/narration/intro-N.mp3: 7.3, 8.2, 8.8 and 10.1 s) plus a moment to read
// the card; the TV also waits for the narrator to finish (useNarratedStep).
export const INTRO: IntroBeat[] = [
  {
    id: "intro-1",
    eyebrow: "1891 · Marlowe Manor",
    title: "A storm. A birthday dinner.",
    text: "Lord Fenwick has invited you all to his birthday dinner. The road has flooded, so nobody leaves before dawn.",
    art: "bg-title-hallway",
    secs: 9,
  },
  {
    id: "intro-2",
    eyebrow: "Then the lights go out",
    title: "One of you is a murderer.",
    text: "When the lights come back on, Lord Fenwick is face-down in the trifle. One of you killed him, and only they know it.",
    art: "bg-blackout-ink",
    secs: 10,
  },
  {
    id: "intro-3",
    eyebrow: "Your secrets are the clues",
    title: "Three questions about you.",
    text: "First you answer three questions on your phone. Your answers are hidden around the house as notes. The murderer's notes give them away.",
    art: "bg-evidence-wall",
    secs: 11,
  },
  {
    id: "intro-4",
    eyebrow: "Catch them before dawn",
    title: "Open locks. Read notes. Vote.",
    text: "Each hour, pairs open locks to find the notes. Then everyone talks it over and votes. Catch the murderer before only one detective is left.",
    art: "bg-vote-dining",
    secs: 12,
  },
];

export const INTRO_MS = INTRO.reduce((t, b) => t + b.secs * 1000, 0);

// Where the intro is, `ms` after it started: the beat showing and how far through it.
export function introAt(ms: number): { beat: number; frac: number; done: boolean } {
  let t = ms;
  if (t < 0) return { beat: 0, frac: 0, done: false };
  for (let i = 0; i < INTRO.length; i++) {
    const len = INTRO[i].secs * 1000;
    if (t < len) return { beat: i, frac: t / len, done: false };
    t -= len;
  }
  return { beat: INTRO.length - 1, frac: 1, done: true };
}

// Remembered per room and per device for the rest of the visit, so coming back to the manor
// ("Choose another story", a refresh) doesn't replay the intro or ask again.
const key = (what: "book" | "intro" | "practice", roomId: string) => `gathering:manor-${what}:${roomId}`;

export type PracticeChoice = "played" | "done" | "skipped";

export function seen(what: "book" | "intro" | "practice", roomId: string): string | null {
  try {
    return sessionStorage.getItem(key(what, roomId));
  } catch {
    return null;
  }
}

export function remember(what: "book" | "intro" | "practice", roomId: string, value: string) {
  try {
    sessionStorage.setItem(key(what, roomId), value);
  } catch {
    // Private mode: the intro may show again after a refresh. Fine.
  }
}
