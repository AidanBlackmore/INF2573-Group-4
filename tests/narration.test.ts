// Narration content: every line the game can read has a recording (or is on the UNRECORDED list),
// every recording belongs to a line, the word timings fit their lines, and every line id the screens
// use exists. Run with `npm test`.
import { execFileSync, spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { WORD_TIMES } from "@/lib/gathering/captions";
import { CHAPTERS } from "@/lib/gathering/content";
import { LINES, UNRECORDED, lineWords, spokenWord } from "@/lib/gathering/lines";
import { INTRO } from "@/lib/gathering/onboarding";
import { BRIEF_BEATS } from "@/lib/gathering/trapped";

const ROOT = join(__dirname, "..");
const DIR = join(ROOT, "public/narration");
const files = readdirSync(DIR).filter((f) => f.endsWith(".mp3")).map((f) => f.slice(0, -4));
const src = (p: string) => readFileSync(join(ROOT, p), "utf8");

describe("narration recordings", () => {
  it("every line has a recording, except the ones listed as unrecorded", () => {
    const missing = Object.keys(LINES).filter((id) => !files.includes(id) && !UNRECORDED.has(id));
    expect(missing).toEqual([]);
  });
  it("the unrecorded list is up to date (nothing on it has a recording now)", () => {
    expect([...UNRECORDED].filter((id) => files.includes(id))).toEqual([]);
    expect([...UNRECORDED].filter((id) => !(id in LINES))).toEqual([]);
  });
  it("every recording belongs to a line", () => {
    expect(files.filter((id) => !(id in LINES))).toEqual([]);
  });
  it("every recording decodes from start to end (needs ffmpeg; skipped without it)", () => {
    let ffmpeg = true;
    try {
      execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    } catch {
      ffmpeg = false;
    }
    if (!ffmpeg) return;
    for (const id of files) {
      const r = spawnSync("ffmpeg", ["-v", "error", "-i", join(DIR, `${id}.mp3`), "-f", "null", "-"], { encoding: "utf8" });
      expect(r.status, id).toBe(0);
      expect(r.stderr.trim(), id).toBe("");
    }
  }, 120_000);
});

describe("word timings", () => {
  it("every recorded line has timings, one per word, in order", () => {
    for (const id of files) {
      const t = WORD_TIMES[id];
      expect(t, `${id} has no word timings`).toBeDefined();
      expect(t.length, `${id}: ${t.length} timings for ${lineWords(id).length} words`).toBe(lineWords(id).length);
      for (let i = 1; i < t.length; i++) expect(t[i], `${id} word ${i}`).toBeGreaterThan(t[i - 1]);
    }
  });
  it("no timings for lines that aren't recorded", () => {
    expect(Object.keys(WORD_TIMES).filter((id) => !files.includes(id))).toEqual([]);
  });
  it("finds the word being spoken from the playback position", () => {
    const t = WORD_TIMES["tb-fixed"]; // That's holding. Good work.
    expect(spokenWord("tb-fixed", 0)).toBe(0);
    expect(spokenWord("tb-fixed", t[1] + 0.01)).toBe(1);
    expect(spokenWord("tb-fixed", t[2] - 0.01)).toBe(1);
    expect(spokenWord("tb-fixed", 99)).toBe(3);
    expect(spokenWord("no-such-line", 1)).toBeNull(); // no timings: the caption lights the line or sentence instead
  });
});

describe("the screens only use lines that exist", () => {
  it("fixed line ids in the TV screens", () => {
    const used = new Set<string>();
    for (const f of ["app/host/tv.tsx", "app/host/trapped.tsx", "app/host/guestbook.tsx"]) {
      for (const m of src(f).matchAll(/<(?:Line|Captain) id=(?:"([^"]+)"|\{([^}]+)\})/g)) {
        if (m[1]) used.add(m[1]);
        else for (const q of m[2].matchAll(/"([a-z0-9]+-[a-z0-9-]+)"/g)) used.add(q[1]); // ids have a hyphen; other strings in the expression are conditions
      }
      for (const m of src(f).matchAll(/cue\("([^"]+)"\)/g)) used.add(m[1]);
    }
    expect(used.size).toBeGreaterThan(30);
    expect([...used].filter((id) => !(id in LINES))).toEqual([]);
  });
  it("line ids made up at run time", () => {
    const made = [
      ...CHAPTERS.map((_, i) => `round-${i + 1}`),
      ...[1, 2, 3, 4].map((n) => `tb-watch-${n}`),
      ...INTRO.map((b) => b.id),
      ...BRIEF_BEATS.map((b) => b.id),
      "verdict-murderer", "verdict-innocent", "verdict-none", "end-detectives", "end-murderer",
    ];
    expect(made.filter((id) => !(id in LINES))).toEqual([]);
  });
  it("no line reads out a screen heading", () => {
    expect(LINES.prologue.startsWith("Murder at Marlowe Manor")).toBe(false);
    CHAPTERS.forEach((c, i) => {
      expect(LINES[`round-${i + 1}`]).toBe(c.text);
    });
  });
});
