// Every narrated line in every story, in one place: its text (which is both what the recording says
// and what the caption shows), its words, and when each word starts in its recording.
// The narrator (sound.ts) and the captions (Line and Caption in app/_ui/bits.tsx) both read from here,
// so the spoken words, the caption and the highlight can't drift apart.

import { WORD_TIMES } from "./captions";
import { NARRATION } from "./content";
import { TB_NARRATION } from "./trapped";

export const LINES: Record<string, string> = { ...NARRATION, ...TB_NARRATION };

// Lines that have no recording yet: the browser's voice reads them (the captions then follow its word
// events, or light up the whole sentence when the voice doesn't report words). Record each one as
// public/narration/<id>.mp3, take it off this list, and add its word timings to captions.ts.
// tests/narration.test.ts checks this list against the files.
export const UNRECORDED = new Set(["book-1", "book-2", "intro-1", "intro-2", "intro-3", "intro-4"]);

export const lineText = (id: string) => LINES[id] ?? "";
export const lineWords = (id: string) => lineText(id).split(/\s+/).filter(Boolean);

// The word being spoken `t` seconds into line `id`'s recording, or null when there are no timings for it.
// Before the first word starts it's the first word (the caption lights up as the line begins).
export function spokenWord(id: string, t: number): number | null {
  const times = WORD_TIMES[id];
  if (!times || times.length !== lineWords(id).length) return null;
  let i = 0;
  while (i + 1 < times.length && times[i + 1] <= t) i++;
  return i;
}
