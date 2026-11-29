// Regression tests for reading portrait descriptions (lib/gathering/look.ts).
// Run with `npm test` (Node's built-in test runner; Node 22.18+ runs TypeScript directly).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY, LOOK_MAX, NAME_MAX, lookProblem, matchLibrary, portraitPrompt, readLook } from "./look.ts";

// The words that, in the old prompt, put glasses and beards on everyone.
const FEATURE_WORDS = /\b(glasses|spectacles|specs|beard|moustache|mustache|stubble|goatee|facial hair|monocle)\b/;
const STYLE_START = "Draw exactly what is described";
const style = (prompt: string) => prompt.slice(prompt.indexOf(STYLE_START));

test("the fixed style text names no features", () => {
  for (const look of ["me", "red scarf", "a woman with a bob", "tall man in a suit"]) {
    assert.doesNotMatch(style(portraitPrompt(look, 1)), FEATURE_WORDS, look);
    assert.doesNotMatch(style(portraitPrompt(look, 1)), /vintage|heavy-lidded|caricature/);
  }
});

test("a minimal description never mentions glasses or facial hair by name", () => {
  for (let seed = 0; seed < 6; seed++) {
    for (const look of ["me", "hi!", "just me", "tall", "red jumper"]) {
      assert.doesNotMatch(portraitPrompt(look, seed), FEATURE_WORDS, `${look} / ${seed}`);
    }
  }
});

test("no stated gender: presentations are spread evenly across players", () => {
  const counts: Record<string, number> = {};
  for (let seed = 0; seed < 300; seed++) {
    const l = readLook("curly hair and a big scarf", seed);
    assert.equal(l.presentationFrom, "seed");
    counts[l.presentation] = (counts[l.presentation] ?? 0) + 1;
  }
  assert.deepEqual(counts, { woman: 100, man: 100, androgynous: 100 });
});

test("the same player keeps the same presentation when redrawing", () => {
  for (let seed = 0; seed < 20; seed++) assert.equal(readLook("tall", seed).presentation, readLook("tall, red scarf", seed).presentation);
});

test("stated presentation wins over the seed", () => {
  const cases: [string, string][] = [
    ["a woman with long braids", "woman"],
    ["she has a pixie cut", "woman"],
    ["old lady, cardigan", "woman"],
    ["a guy in a hoodie", "man"],
    ["bald man with a goatee", "man"],
    ["he wears a flat cap", "man"],
    ["non-binary, buzz cut", "androgynous"],
    ["androgynous, long coat", "androgynous"],
    ["a woman in her dad's coat", "woman"],
  ];
  for (const [look, p] of cases) {
    for (let seed = 0; seed < 3; seed++) {
      const l = readLook(look, seed);
      assert.equal(l.presentation, p, look);
      assert.equal(l.presentationFrom, "said", look);
      assert.ok(portraitPrompt(look, seed).startsWith(`A head-and-shoulders portrait of ${p === "androgynous" ? "an androgynous person" : `a ${p}`}`));
    }
  }
});

test("gender words inside other words don't count", () => {
  for (const look of ["human shield of a scarf", "a person with a hemp shirt", "chef's apron, others say I'm tall", "the batman t-shirt"]) {
    assert.equal(readLook(look, 0).presentationFrom, "seed", look);
  }
});

test("ruled-out features are never named in the prompt", () => {
  const cases: [string, string[]][] = [
    ["a man with no beard and no glasses", ["facialHair", "glasses"]],
    ["no glasses or facial hair, short hair", ["glasses", "facialHair"]],
    ["without a beard or moustache, red hoodie", ["facialHair"]],
    ["glasses: none, beard-free", ["glasses", "facialHair"]],
    ["I don't wear glasses. Ponytail and freckles", ["glasses"]],
    ["doesn't have a beard", ["facialHair"]],
    ["not wearing glasses", ["glasses"]],
    ["w/o specs", ["glasses"]],
    ["NO GLASSES, NO BEARD", ["glasses", "facialHair"]],
    ["no hat, curly hair", ["hat"]],
    ["no earrings, plain t-shirt", ["jewellery"]],
    ["no makeup, freckles", ["makeup"]],
    ["no tattoos", ["tattoos"]],
  ];
  for (const [look, without] of cases) {
    const l = readLook(look, 1);
    for (const f of without) assert.ok(l.without.includes(f as never), `${look}: ${f} should be ruled out, got ${l.without}`);
    const p = portraitPrompt(look, 1);
    assert.doesNotMatch(p, /\b(no|not|without|none|free)\b/i, `${look}: negations reach the model:\n${p}`);
    if (without.includes("glasses")) assert.doesNotMatch(p, /glasses|specs|spectacles/i, look);
    if (without.includes("facialHair")) assert.doesNotMatch(p, /beard|moustache|mustache|facial hair/i, look);
    if (without.includes("hat")) assert.doesNotMatch(p, /\bhat\b/i, look);
  }
});

test("ruled-out features become positive phrases", () => {
  assert.match(portraitPrompt("a man with no beard", 0), /clean-shaven/i);
  assert.match(portraitPrompt("woman, no glasses", 0), /both eyes fully visible/i);
  assert.match(portraitPrompt("no hat", 0), /bare head/i);
  assert.match(portraitPrompt("no hair", 0), /bald/i);
});

test("ruling one thing out keeps the rest of the description", () => {
  assert.equal(readLook("no glasses, curly red hair, denim jacket", 0).text, "curly red hair, denim jacket");
  assert.equal(readLook("a woman with no glasses and long braids", 0).text, "a woman and long braids");
  assert.equal(readLook("tall man, no beard, flat cap", 0).text, "tall man, flat cap");
  assert.equal(readLook("no facial hair, long hair", 0).text, "long hair");
});

test("asked-for features are kept", () => {
  const cases: [string, RegExp][] = [
    ["round glasses and a beard", /round glasses and a beard/],
    ["bald guy with a goatee", /goatee/],
    ["big moustache, top hat", /big moustache, top hat/],
    ["never without my hat", /hat/],
    ["sunglasses on my head", /sunglasses/],
    ["no-nonsense look, denim jacket", /no-nonsense look, denim jacket/],
  ];
  for (const [look, re] of cases) assert.match(portraitPrompt(look, 2), re, look);
  assert.ok(readLook("never without my hat", 0).with.includes("hat"));
});

test("counterweights only where the player said nothing either way", () => {
  // Nothing said about facial hair: the model's habit of beards on men is countered...
  assert.match(portraitPrompt("a man in a suit", 0), /clean-shaven/i);
  // ...but never against what they asked for.
  assert.doesNotMatch(portraitPrompt("a man with a big beard", 0), /clean-shaven/i);
  // Nothing said about glasses: eyes visible. Asked for glasses: no counterweight.
  assert.match(portraitPrompt("red scarf", 0), /eyes clearly visible/i);
  assert.doesNotMatch(portraitPrompt("round glasses", 0), /eyes clearly visible|both eyes/i);
  assert.doesNotMatch(portraitPrompt("an eyepatch", 0), /eyes clearly visible/i);
});

test("'no facial hair' doesn't make anyone bald", () => {
  const l = readLook("no facial hair", 0);
  assert.ok(l.without.includes("facialHair"));
  assert.ok(!l.without.includes("hair"));
  assert.doesNotMatch(portraitPrompt("no facial hair, long hair", 0), /bald/);
});

test("the prompt is deterministic", () => {
  assert.equal(portraitPrompt("curly hair, no glasses", 5), portraitPrompt("curly hair, no glasses", 5));
});

test("pre-drawn fallback never shows what was ruled out", () => {
  const glasses = Object.keys(LIBRARY).filter((k) => LIBRARY[k].has.includes("glasses")).map((k) => `/portraits/${k}.jpg`);
  const beards = Object.keys(LIBRARY).filter((k) => LIBRARY[k].has.includes("facialHair")).map((k) => `/portraits/${k}.jpg`);
  for (let seed = 0; seed < 50; seed++) {
    for (const look of ["no glasses, glasses lover", "curly hair, no glasses, headphones", "old man with no glasses", "doctor, no beard, no glasses"]) {
      assert.ok(!glasses.includes(matchLibrary(look, seed)), `${look} / ${seed}`);
    }
    assert.ok(!beards.includes(matchLibrary("old doctor without a beard", seed)));
  }
});

test("pre-drawn fallback follows presentation", () => {
  const women = Object.keys(LIBRARY).filter((k) => LIBRARY[k].p === "woman").map((k) => `/portraits/${k}.jpg`);
  const men = Object.keys(LIBRARY).filter((k) => LIBRARY[k].p === "man").map((k) => `/portraits/${k}.jpg`);
  for (let seed = 0; seed < 30; seed++) {
    assert.ok(women.includes(matchLibrary("a woman in a waistcoat with a monocle", seed)));
    assert.ok(men.includes(matchLibrary("a man in an apron", seed)) || matchLibrary("a man in an apron", seed) === "/portraits/cook.jpg");
  }
});

test("pre-drawn fallback still matches words", () => {
  assert.equal(matchLibrary("a man with a chef's apron and a baker's hat", 0), "/portraits/cook.jpg");
  assert.equal(matchLibrary("woman, goggles, overalls and a wrench", 0), "/portraits/mechanic.jpg");
});

test("description and name limits", () => {
  assert.equal(lookProblem("hi"), "Describe what you look like first.");
  assert.equal(lookProblem("x".repeat(LOOK_MAX)), null);
  assert.ok(lookProblem("x".repeat(LOOK_MAX + 1)));
  assert.ok(lookProblem("a big knife"));
  assert.equal(lookProblem("skill and Sussex"), null);
  assert.ok(NAME_MAX >= 20);
});

test("short hair isn't read as bald", () => {
  for (const look of ["bleached buzz cut", "crew cut", "shaved sides, long top", "pixie cut"]) {
    assert.ok(!readLook(look, 0).without.includes("hair"), look);
    assert.doesNotMatch(portraitPrompt(look, 0), /bald/, look);
  }
  assert.ok(readLook("bald, big smile", 0).without.includes("hair"));
});
