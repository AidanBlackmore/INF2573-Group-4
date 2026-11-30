// Everything the screens say and show for Murder at Marlowe Manor.
// The rules and anything secret (who the murderer is, lock answers) live in the
// database; see supabase/migrations/0001_the_gathering.sql.

import { BANK } from "./bank";
import { INTRO } from "./onboarding";

export const TITLE = "Murder at Marlowe Manor";

// ---------- The Gathering: the stories ----------
// The group browses these together after joining. Marlowe Manor and Trapped Below are playable;
// the order matches rooms.focus in the database (0 = Marlowe Manor, 1 = Trapped Below).
export type Sky = "rain" | "dust" | "stars" | "bubbles";
export type Story = {
  key: string;
  short: string;
  title: string;
  tag: string;
  line: string;
  desc: string;
  chips: string[];
  bg: string;
  thumb: string;
  // The story's own colours: accent, title ink and its card on phones.
  hue: string;
  ink: string;
  tile: string;
  sky: Sky;
  music: "marlowe" | "deep" | null;
  open: boolean;
  coming?: boolean;
};
const COMING: Omit<Story, "key"> = {
  short: "Coming soon", title: "Coming soon", tag: "Uncharted", line: "Coming soon", desc: "New worlds, same game. This timeline is still being written.",
  chips: [], bg: "", thumb: "", hue: "#ededef", ink: "#ededef", tile: "#ededef", sky: "stars", music: null, open: false, coming: true,
};
export const STORIES: Story[] = [
  {
    key: "marlowe", short: "Marlowe Manor", title: "Murder at Marlowe Manor", tag: "Timeline 01 · 1891", line: "One of you is the murderer.",
    desc: "A storm traps everyone at Lord Fenwick's birthday dinner. By dessert, he's dead, and one of you knows why.",
    chips: ["3–6 players", "25 min", "1 murderer"], bg: "/figma/bg-marlowe-hall.jpg", thumb: "/figma/bg-map-exterior.jpg",
    hue: "#c42b22", ink: "#e8d9b8", tile: "#e8d9b8", sky: "rain", music: "marlowe", open: true,
  },
  {
    // The key is from when it was called Station Zero; analytics keep counting it as the same story.
    key: "station", short: "Trapped Below", title: "Trapped Below", tag: "Timeline 02 · 2187 · 412 m down", line: "One of you is the saboteur.",
    desc: "The research sub Meridian creeps along the trench floor. Systems keep failing, the air is running out, and someone aboard wants it that way.",
    chips: ["3–6 players", "25 min", "1 saboteur"], bg: "/trapped/bg/exterior.webp", thumb: "/trapped/bg/exterior.webp",
    hue: "#e8833a", ink: "#d8ece9", tile: "#d5e0e0", sky: "bubbles", music: "deep", open: true,
  },
  { key: "soon-1", ...COMING },
  { key: "soon-2", ...COMING },
];

// The three questions each player answers, from the question bank shared with Trapped Below
// (lib/gathering/bank.ts). They can shuffle any of them. Every answer becomes a note hidden in the house.
export const QUESTIONS = BANK;

// How each answer reads when it's found as a note about the murderer.
const CLUE_LEAD: Record<string, string> = {
  [BANK[0]]: "what's always in the murderer's bag or pockets is",
  [BANK[1]]: "the murderer's usual café order is",
  [BANK[2]]: "the first thing the murderer does when they get home is",
  [BANK[3]]: "the murderer's lock screen is",
  [BANK[4]]: "a rule the murderer breaks every single day is",
  [BANK[5]]: "the murderer's go-to karaoke song is",
  [BANK[6]]: "a food combo the murderer loves (and everyone hates) is",
  [BANK[7]]: "what the murderer has rewatched the most is",
  [BANK[8]]: "what the murderer would order from Lord Fenwick's cook is",
  [BANK[9]]: "the dumbest way the murderer has hurt themselves is",
  [BANK[10]]: "the weirdest thing the murderer has ever eaten is",
  [BANK[11]]: "the most impulsive thing the murderer has bought is",
  [BANK[12]]: "the murderer's most irrational fear is",
  [BANK[13]]: "the celebrity the murderer has been told they look like is",
  [BANK[14]]: "a job the murderer would be weirdly good at is",
  [BANK[15]]: "what the murderer could teach this group in 10 minutes is",
  [BANK[16]]: "the murderer's pettiest pet peeve is",
  [BANK[17]]: "a useless thing the murderer is weirdly good at is",
  [BANK[18]]: "in a zombie apocalypse, the murderer's role is",
  [BANK[19]]: "the murderer's autobiography would be called",
  [BANK[20]]: "the gift the murderer would bring to Lord Fenwick's birthday is",
  [BANK[21]]: "the murderer's party trick is",
};

// How a note opens: the murderer's notes say "the murderer", everyone else's "an innocent person".
export function noteLead(question: string, murderer: boolean): string {
  const base = CLUE_LEAD[question] ?? `when asked "${question}", the murderer answered`;
  return murderer ? base : base.replace("the murderer's", "an innocent person's").replace("the murderer", "an innocent person");
}

// The whole note, as everyone reads it at the meeting.
export function noteText(note: { q: string; a: string; murderer: boolean }): string {
  return `It says ${noteLead(note.q, note.murderer)}: “${note.a.replace(/[.!]$/, "")}”.`;
}

// One partner's half of a torn note.
export function halfText(note: { q: string; murderer: boolean; half: number; words: string }): string {
  return note.half === 0
    ? `…${noteLead(note.q, note.murderer)}: “${note.words} …`
    : `… ${note.words || "(the rest is torn off)"}”`;
}

// The story. Lord Fenwick kept a file of secrets on every guest; each round is an hour of the night.
export const PROLOGUE =
  "A storm has trapped you at Marlowe Manor for Lord Fenwick's birthday dinner. The lights went out, and when they came back on, he was face-down in the trifle. He kept secret files on every guest, locked around the house. One of you killed him to keep yours buried.";

export const CHAPTERS = [
  { time: "Nine o'clock", title: "The empty chair", text: "The road has flooded. Lord Fenwick's files on all of you are locked around the house. Find them." },
  { time: "Ten o'clock", title: "The lights flicker", text: "Someone's glass of port is empty. Wet footprints lead to the cellar. More files wait behind locks." },
  { time: "Eleven o'clock", title: "The dog won't stop barking", text: "The spaniel sits by a door nobody admits opening. The murderer has had all night to tidy up." },
  { time: "Midnight", title: "Twelve strokes", text: "The clock strikes twelve. The killer is getting comfortable, and comfortable people make mistakes." },
  { time: "One o'clock", title: "Candlelight", text: "The power is out. You search by candlelight, close enough to hear each other breathe." },
  { time: "Four o'clock", title: "Before dawn", text: "When the road clears, the murderer walks free. This is your last chance." },
];
export const chapterOf = (round: number) => CHAPTERS[Math.min(Math.max(round, 1), CHAPTERS.length) - 1];

// Every narrated line, word for word: exactly what the recording at /narration/<id>.mp3 says and
// what the TV shows as its caption (Line in app/_ui/bits.tsx shows this text, nothing else).
// Headings on screen (the story's title, a chapter's hour and name) are not read out.
// A line without a recording is read by the browser's own voice. Lines never include player names.
export const NARRATION: Record<string, string> = {
  // Stepping into the manor: the guest book (app/host/guestbook.tsx), then the intro (lib/gathering/onboarding.ts).
  "book-1": "Before dinner, Lord Fenwick asks each guest to sign his visitors' book.",
  "book-2": "Everyone is here. The doors are locked, and the night begins.",
  ...Object.fromEntries(INTRO.map((b) => [b.id, b.text])),
  prologue: PROLOGUE,
  ...Object.fromEntries(CHAPTERS.map((c, i) => [`round-${i + 1}`, c.text])),
  quiet: "The house is quiet. Nobody points a finger yet.",
  gather: "Everyone gathers in the Grand Hall.",
  scream: "A scream echoes through the house. Someone won't be joining you for dessert.",
  "no-clues": "No murderer's notes yet. Who's been acting strangely?",
  meeting: "Somebody at this table is lying. Who spends the night in the wine cellar?",
  "verdict-murderer": "They lock the accused in the wine cellar. A quiet laugh, then silence. The footsteps upstairs stop.",
  "verdict-innocent": "They lock the accused in the wine cellar. An hour later, the footsteps upstairs start again.",
  "verdict-none": "Nobody agrees. Everyone drifts back into the dark.",
  "end-detectives": "Dawn. The police find the murderer by the fire, Lord Fenwick's file in their lap.",
  "end-murderer": "Dawn. The road clears, and the murderer walks out with Lord Fenwick's last secret.",
};

export const MEET_PROMPTS = [
  "Read your notes aloud. Whose could they be?",
  "Does a note sound like you? Tell the real story.",
  "Whose guesses keep pointing away from themselves?",
];

// ---------- the house ----------
export type RoomKey = "library" | "study" | "conservatory" | "ballroom" | "hall" | "dining" | "cellar" | "kitchen" | "billiards";

export const ROOM_NAMES: Record<RoomKey, string> = {
  library: "Library", study: "Study", conservatory: "Conservatory",
  ballroom: "Ballroom", hall: "Grand Hall", dining: "Dining Room",
  cellar: "Wine Cellar", kitchen: "Kitchen", billiards: "Billiard Room",
};
export const roomName = (key: string | null | undefined) => ROOM_NAMES[key as RoomKey] ?? "somewhere";

// Floor plan: each room's rectangle on the drawing (x, y, width, height).
export const PLAN: Record<RoomKey, [number, number, number, number]> = {
  library: [10, 10, 200, 140], study: [210, 10, 150, 140], conservatory: [360, 10, 250, 140],
  ballroom: [10, 150, 180, 150], hall: [190, 150, 220, 150], dining: [410, 150, 200, 150],
  cellar: [10, 300, 150, 130], kitchen: [160, 300, 250, 130], billiards: [410, 300, 200, 130],
};

// A line of story for each pair, so the TV reads like the night unfolding.
export const BEATS: Record<RoomKey, string> = {
  library: "slip between the shelves of the Library", study: "ease open the Study door",
  conservatory: "push through the ferns of the Conservatory", ballroom: "cross the dark Ballroom floor",
  hall: "climb the Grand Hall stairs", dining: "circle the Dining Room table",
  cellar: "creep down into the Wine Cellar", kitchen: "search the cold Kitchen", billiards: "slip into the Billiard Room",
};

// The room each pair opened, from the design system's backgrounds (closest match where there's no dedicated room art).
export const ROOM_SCENE: Record<RoomKey, string> = {
  library: "bg-room-library", dining: "bg-vote-dining", ballroom: "bg-title-hallway", hall: "bg-lobby-entrance",
  study: "bg-evidence-wall", cellar: "bg-blackout-ink", conservatory: "bg-map-exterior", kitchen: "bg-evidence-wall",
  billiards: "bg-title-hallway",
};

// ---------- locks ----------
export type LockType = "lie" | "charade" | "sketch" | "fuse";
export const LOCK_NAME: Record<LockType, string> = { lie: "Two truths and a lie", charade: "charades", sketch: "a sketch", fuse: "a fuse box" };
export const WIRE_HEX: Record<string, string> = { red: "#dc2626", blue: "#2563eb", yellow: "#facc15", white: "#f5f5f4", black: "#1c1917" };
export const FUSE_RULES = [
  "If there are no red wires, cut the second wire.",
  "Otherwise, if the last wire is white, cut the last wire.",
  "Otherwise, if there is more than one blue wire, cut the last blue wire.",
  "Otherwise, cut the first wire.",
];

// ---------- small helpers ----------
export const names = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list.join(""));
export const fmt = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
