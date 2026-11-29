// Character portraits: what a player looks like, in the house pen-and-ink style.
// Shared by the phone (lib/gathering/portrait.ts) and the drawing route
// (app/api/portrait/route.ts), so both read descriptions the same way.
// Regression tests: lib/gathering/look.test.ts (`npm test`).

export const LOOK_MAX = 160;
// Longest name. Also checked in the database (players.name, set_name_look).
export const NAME_MAX = 20;
// Drawings per player, also enforced by use_draw() in the database.
export const DRAWS = 4;

// The TV is shared, so some words never get drawn. Checked on the phone and on the server.
const BLOCKED = [
  "nude", "naked", "nsfw", "sexy", "sex", "porn", "boob", "breast", "penis", "vagina", "genital", "lingerie", "bikini",
  "blood", "gore", "corpse", "dead body", "decapitat", "suicide", "kill", "gun", "rifle", "pistol", "knife", "weapon",
  "nazi", "swastika", "kkk", "hitler", "terrorist",
  "fuck", "shit", "cunt", "bitch", "dick", "cock", "slut", "whore", "nigg", "fag", "retard",
];

// Why a description can't be drawn, or null when it's fine.
export function lookProblem(look: string): string | null {
  const t = look.trim().toLowerCase();
  if (t.length < 3) return "Describe what you look like first.";
  if (t.length > LOOK_MAX) return `Keep it under ${LOOK_MAX} characters.`;
  // Matched at the start of a word, so "skill" or "Sussex" are fine.
  if (BLOCKED.some((w) => new RegExp(`(^|[^a-z])${w}`).test(t))) return "That one won't go on the TV. Describe your hair, face, clothes or a hat instead.";
  return null;
}

// ---------- Reading a description ----------
//
// Why this exists: FLUX (the drawing model) has no "negative prompt", and it draws every
// noun it reads, even after "no". So "no glasses" puts glasses on the face. And anything the
// fixed style text names (the old prompt listed "glasses" and "facial hair") ends up on
// nearly everyone. So:
//   1. Anything the player rules out ("no glasses", "without a beard", "glasses: none") is cut
//      from the text and replaced with a positive phrase ("both eyes fully visible").
//   2. The style text names no features at all.
//   3. Where the model has a strong habit the player didn't ask for (beards on men, a man when
//      nobody said), a neutral counterweight is added: "clean-shaven", and a woman, a man or an
//      androgynous person picked evenly from a per-player seed.

export type Presentation = "woman" | "man" | "androgynous";

export type Feature =
  | "glasses" | "facialHair" | "hat" | "hair" | "jewellery" | "makeup" | "tattoos" | "freckles" | "wrinkles" | "headphones";

type FeatureInfo = { words: string[]; absent: string };

// Order matters: facial hair is checked before hair, so "no facial hair" doesn't make anyone bald.
// `words` are matched as whole words, with an optional plural "s"/"es".
const FEATURES: Record<Feature, FeatureInfo> = {
  glasses: {
    words: ["glasses", "specs", "spectacles", "eyeglasses", "sunglasses", "sunnies", "shades", "monocle", "goggles", "eyewear", "bifocals", "lenses", "frames"],
    absent: "both eyes fully visible with nothing over them",
  },
  facialHair: {
    words: ["facial hair", "beard", "bearded", "moustache", "mustache", "mustachio", "stache", "tache", "stubble", "stubbly", "goatee", "sideburns", "whiskers", "mutton chops", "soul patch", "five o'clock shadow"],
    absent: "clean-shaven, smooth bare chin and upper lip",
  },
  hat: {
    words: ["hat", "cap", "beanie", "bonnet", "beret", "hood", "hoodie hood", "helmet", "fedora", "bowler", "top hat", "trilby", "crown", "tiara", "headscarf", "bandana", "headwear", "sombrero", "stetson", "toque"],
    absent: "bare head, hair uncovered",
  },
  hair: {
    words: ["hair"],
    absent: "completely bald, smooth shaved head",
  },
  jewellery: {
    words: ["jewellery", "jewelry", "earring", "earrings", "necklace", "piercing", "piercings", "nose ring", "pendant", "chain", "hoops", "studs"],
    absent: "plain bare ears and neck",
  },
  makeup: {
    words: ["makeup", "make-up", "make up", "lipstick", "eyeliner", "mascara", "eyeshadow"],
    absent: "natural bare face",
  },
  tattoos: { words: ["tattoo", "tattoos", "tats", "tattooed"], absent: "plain unmarked skin" },
  freckles: { words: ["freckles", "freckle", "freckled"], absent: "clear even skin" },
  wrinkles: { words: ["wrinkles", "wrinkle", "wrinkly", "wrinkled"], absent: "smooth unlined skin" },
  headphones: { words: ["headphones", "headset", "earphones", "earbuds"], absent: "bare ears" },
};

// Words that already settle a feature without naming it, so no counterweight is added.
const SAYS_FACIAL_HAIR = /\b(clean[- ]?shaven|shaven|shaved face|beardless|smooth[- ]faced?)\b/;
const SAYS_BALD = /\b(bald|shaved head|shaven head|hairless)\b/;
// Anything about the eyes: then "both eyes fully visible" would get in the way (an eyepatch).
const SAYS_EYES = /\b(eye|eyes|eyepatch|eye patch|squint|wink)\b/;

const PRESENTATION_WORDS: Record<Presentation, string[]> = {
  androgynous: ["non-binary", "nonbinary", "non binary", "enby", "androgynous", "genderqueer", "genderfluid", "gender-fluid", "agender", "gender neutral", "gender-neutral", "they/them", "neither"],
  woman: ["woman", "women", "girl", "lady", "female", "feminine", "she", "her", "hers", "mum", "mom", "mother", "wife", "girlfriend", "queen", "grandma", "granny", "nan", "aunt", "auntie", "sister", "daughter", "gal", "madam", "princess", "femme", "actress", "waitress", "lass"],
  man: ["man", "men", "guy", "boy", "male", "masculine", "he", "him", "his", "dad", "father", "husband", "boyfriend", "king", "grandpa", "grandad", "granddad", "uncle", "brother", "son", "gentleman", "gent", "bloke", "dude", "lad", "sir", "prince", "chap", "fella", "fellow"],
};
const SUBJECT: Record<Presentation, string> = { woman: "a woman", man: "a man", androgynous: "an androgynous person" };
const PRESENTATIONS: Presentation[] = ["woman", "man", "androgynous"];

// "no", "without", "not wearing"... always followed by a space, so "no-nonsense" stays.
const NEGATION =
  /\b(?:with\s+no|with\s+out|without|w\/o|no|not\s+wearing|not\s+wear|not\s+any|not\s+a|isn'?t\s+wearing|aren'?t\s+wearing|doesn'?t\s+(?:wear|have)|don'?t\s+(?:wear|have)|do\s+not\s+(?:wear|have)|does\s+not\s+(?:wear|have)|never\s+wears?|never|zero|free\s+of|minus|sans|not)\s+/g;
// Where a ruled-out phrase ends: punctuation, or a word that starts something new.
// "and" ends it only when it isn't joining two ruled-out things ("no glasses and no beard" is
// handled by the second "no"; "no glasses or beard" keeps both).
const SPAN_END = /[,.;!?\n]|\s(?:but|with|wearing|has|have|plus|and|in|on)\s/;
// "glasses: none", "beard-free", "hat off".
const POSTFIX = (w: string) => new RegExp(`\\b${esc(w)}s?\\s*[:=-]?\\s*(?:free|none|nope|off|no|never|0)\\b`, "g");

export type Look = {
  // The player's own words with every ruled-out phrase removed: safe to give the model.
  text: string;
  // Features the player ruled out.
  without: Feature[];
  // Features the player asked for.
  with: Feature[];
  presentation: Presentation;
  // "said" when the description gave it, "seed" when it was picked evenly at random.
  presentationFrom: "said" | "seed";
};

// Reads a description. `seed` picks the presentation when the description doesn't give one,
// so it should stay the same for a player (redraws keep the same person) but differ between them.
export function readLook(look: string, seed = 0): Look {
  let t = ` ${normalise(look)} `;
  const without = new Set<Feature>();

  // 1. Ruled out after the word: "glasses: none", "beard-free".
  for (const [f, info] of entries(FEATURES)) {
    for (const w of info.words) {
      const re = POSTFIX(w);
      if (re.test(t)) {
        without.add(f);
        t = t.replace(re, " ");
      }
    }
  }

  // 2. Ruled out before the word: "no glasses", "without a beard or moustache".
  let out = "";
  let i = 0;
  NEGATION.lastIndex = 0;
  for (let m = NEGATION.exec(t); m; m = NEGATION.exec(t)) {
    if (m.index < i) continue;
    const start = m.index + m[0].length;
    const rest = t.slice(start);
    // "never without my hat" says the opposite: keep the hat, drop both negations.
    const twice = /^(?:without|w\/o|no)\s+/.exec(rest);
    if (twice) {
      out += t.slice(i, m.index);
      i = start + twice[0].length;
      NEGATION.lastIndex = i;
      continue;
    }
    const end = rest.search(SPAN_END);
    const span = end < 0 ? rest : rest.slice(0, end);
    featuresIn(span).forEach((f) => without.add(f));
    // Drop the negation and what it rules out. A negation that rules out nothing we know
    // ("not tall") is dropped too: the model would draw "tall".
    out += t.slice(i, m.index);
    i = start + span.length;
    NEGATION.lastIndex = i;
  }
  out += t.slice(i);
  t = out;

  // 3. Anything ruled out never reaches the model by name, even if it's still in the text
  //    ("no beard. big beard energy"). Hair is only cut as a whole word, not "facial hair".
  for (const f of without) {
    for (const w of [...FEATURES[f].words].sort((a, b) => b.length - a.length)) {
      const re = f === "hair" ? /(?<!facial )\bhairs?\b/g : new RegExp(`\\b${esc(w)}s?\\b`, "g");
      t = t.replace(re, " ");
    }
  }

  // Said without naming the feature: "clean-shaven", "bald". Nothing to cut from the text.
  if (SAYS_FACIAL_HAIR.test(t) && !featuresIn(t).includes("facialHair")) without.add("facialHair");
  if (SAYS_BALD.test(t)) without.add("hair");

  const text = tidy(t);
  const said = presentationIn(text);
  const presentation = said ?? PRESENTATIONS[(seed >>> 0) % PRESENTATIONS.length];
  const withList = (Object.keys(FEATURES) as Feature[]).filter((f) => !without.has(f) && featuresIn(text).includes(f));
  return { text, without: [...without], with: withList, presentation, presentationFrom: said ? "said" : "seed" };
}

// The player's words go inside this fixed prompt, so everyone is drawn in the same hand.
// The phone then turns the result into ink on paper with a hand-drawn border (portrait.ts).
// Bump this whenever portraitPrompt's wording changes, so PostHog can compare the versions'
// evaluation scores (it's sent as `prompt_version` with every drawing).
export const PROMPT_VERSION = "v3";

// v3: ruled-out features become positive phrases and never reach the model by name; the style
// text names no features (v2 listed "glasses" and "facial hair", so nearly everyone got both);
// no "vintage" or "heavy-lidded", which aged everyone; an even pick of presentation when the
// player didn't give one, because the model's "person" is nearly always a man.
// v2: the player's description comes first (FLUX weighs the start most), their clothes win
// over the style, and the style matches the Figma avatars (public/figma/av-*.jpg).
export function portraitPrompt(look: string, seed = 0): string {
  const l = readLook(look, seed);
  const details: string[] = l.without.map((f) => FEATURES[f].absent);
  // Counterweights for the model's habits, only where the player said nothing either way.
  const facialHairSaid = l.with.includes("facialHair") || l.without.includes("facialHair");
  if (!facialHairSaid && l.presentation !== "woman") details.push("clean-shaven");
  const eyesSaid = l.with.includes("glasses") || l.without.includes("glasses") || SAYS_EYES.test(l.text);
  if (!eyesSaid) details.push("eyes clearly visible");
  const subject = SUBJECT[l.presentation];
  // "a woman" on its own is already the subject.
  const text = PRESENTATION_WORDS[l.presentation].includes(l.text.replace(/^(?:an?|the)\s+/, "")) ? "" : l.text;
  return (
    `A head-and-shoulders portrait of ${subject}` +
    (text ? `: ${text}. ` : ". ") +
    (details.length ? `${cap(details.join(", "))}. ` : "") +
    "Draw exactly what is described and nothing extra. " +
    "Drawn in thick, confident black brush-ink lines as a characterful illustrated portrait: " +
    "gently stylised features, flat shading with only a little hatching, on warm cream paper. " +
    "One person, centred, cropped tightly at the shoulders."
  );
}

// ---------- Pre-drawn portraits ----------

// Pre-drawn portraits (public/portraits), used when the drawing service is busy, slow or out of
// today's free allowance. The phone picks the one whose words best match the description, never
// one with something the player ruled out, and preferring the right presentation.
// `has` is what's actually in each picture.
export const LIBRARY: Record<string, { tags: string; p: Presentation | "any"; has: Feature[] }> = {
  butler: { tags: "butler suit bow tie bowtie tuxedo tired sad slick neat tall thin short hair formal waiter", p: "man", has: [] },
  maid: { tags: "maid apron bonnet dark hair bun worried servant collar dress", p: "woman", has: ["hat"] },
  lady: { tags: "lady big hat wide hat flower necklace pendant elegant curls blonde fancy dress posh", p: "woman", has: ["hat", "jewellery"] },
  lord: { tags: "lord monocle moustache mustache old bald grey gray white hair waistcoat rich posh gentleman tie elderly", p: "man", has: ["glasses", "facialHair"] },
  gardener: { tags: "gardener straw hat stubble beard overalls leaf farmer scruffy young dungarees", p: "man", has: ["hat", "facialHair"] },
  captain: { tags: "captain cap uniform navy officer sailor anchor leader boss moustache mustache", p: "man", has: ["hat", "facialHair"] },
  mechanic: { tags: "mechanic engineer goggles freckles overalls wrench tools messy curly dungarees", p: "woman", has: [] },
  radio: { tags: "radio headphones headset glasses specs curly sweater jumper vest music nerd", p: "any", has: ["glasses", "headphones"] },
  cook: { tags: "cook chef apron round smile happy food baker scarf chubby", p: "any", has: ["hat"] },
  doctor: { tags: "doctor old beard grey gray white glasses stethoscope coat professor elderly scientist wild hair", p: "man", has: ["glasses", "facialHair"] },
  navigator: { tags: "navigator map cap bun scarf explorer compass", p: "woman", has: ["hat"] },
};

export function matchLibrary(look: string, seed = 0): string {
  const l = readLook(look, seed);
  const words = new Set(l.text.replace(/[^a-z ]/g, " ").split(/\s+/).filter(Boolean));
  let best = "", top = -Infinity;
  for (const [key, e] of Object.entries(LIBRARY)) {
    let score = e.tags.split(" ").filter((w) => words.has(w)).length;
    // Never show what the player ruled out.
    if (e.has.some((f) => l.without.includes(f))) score -= 100;
    // The right presentation matters more than a matching hat.
    if (e.p === l.presentation || (e.p === "any" && l.presentation === "androgynous")) score += 3;
    else if (e.p === "any") score += 2;
    else score -= 3;
    // Glasses and beards the player didn't ask for count against a picture.
    for (const f of e.has) if (!l.with.includes(f)) score -= 0.5;
    // Ties go to a stable but varied pick, so two players with no matches don't get the same one.
    score += (hash(`${seed}:${look}:${key}`) % 1000) / 10000;
    if (score > top) [best, top] = [key, score];
  }
  return `/portraits/${best}.jpg`;
}

// ---------- Helpers ----------

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function normalise(look: string) {
  return look
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^\p{L}\p{N} ,.;:!?'&/=-]/gu, " ")
    .replace(/\s+/g, " ");
}

function tidy(t: string) {
  return t
    .replace(/[:=]/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/([,.;!?])(?:\s*[,.;!?])+/g, "$1")
    .replace(/\b(?:with|and|or|wearing|plus|but|a|an)\s*(?=[,.;!?]|$)/g, "")
    .replace(/\b(?:and|or|but)\s+(?=(?:and|or|but)\b)/g, "")
    // "I don't wear glasses." leaves a lonely "i".
    .replace(/(?:^|(?<=[,.;!?]\s?))\s*i\s*(?=[,.;!?]|$)/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,.;!?&/-]+|[\s,.;!?&/-]+$/g, "")
    .replace(/\s+([,.;!?])/g, "$1")
    .trim();
}

function featuresIn(s: string): Feature[] {
  const found: Feature[] = [];
  let rest = ` ${s} `;
  for (const [f, info] of entries(FEATURES)) {
    const hit = info.words.find((w) => new RegExp(`\\b${esc(w)}s?\\b`).test(rest));
    if (hit) {
      found.push(f);
      // "facial hair" shouldn't also count as hair.
      if (f === "facialHair") rest = rest.replace(/\bfacial hair\b/g, " ");
    }
  }
  return found;
}

function presentationIn(s: string): Presentation | null {
  let best: Presentation | null = null, at = Infinity;
  for (const p of PRESENTATIONS) {
    for (const w of PRESENTATION_WORDS[p]) {
      const m = new RegExp(`(?:^|[^\\p{L}'])${esc(w)}(?![\\p{L}])`, "u").exec(s);
      // Non-binary words win outright ("a non-binary woman" is still non-binary); otherwise the
      // first word said ("a woman in her dad's coat").
      if (m && (p === "androgynous" ? -1 : m.index) < at) [best, at] = [p, p === "androgynous" ? -1 : m.index];
    }
  }
  return best;
}

function entries<K extends string, V>(o: Record<K, V>) {
  return Object.entries(o) as [K, V][];
}

function esc(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
