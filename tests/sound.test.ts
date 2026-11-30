// @vitest-environment jsdom
// The narrator's lifecycle and the master volume, with a fake audio element and a fake browser voice
// (jsdom has neither). Run with `npm test`. Real playback in a browser: `npm run test:audio`.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WORD_TIMES } from "@/lib/gathering/captions";

type Listener = () => void;
class FakeAudio {
  static all: FakeAudio[] = [];
  static block = false;
  src = "";
  currentTime = 0;
  duration = 5;
  volume = 1;
  muted = false;
  paused = true;
  ended = false;
  preload = "";
  plays = 0;
  pauses = 0;
  onplay: Listener | null = null;
  onended: Listener | null = null;
  onerror: Listener | null = null;
  private listeners: Record<string, Listener[]> = {};
  constructor(src?: string) {
    if (src) this.src = src;
    FakeAudio.all.push(this);
  }
  addEventListener(type: string, fn: Listener) {
    (this.listeners[type] ??= []).push(fn);
  }
  play() {
    if (FakeAudio.block && !this.src.startsWith("data:")) return Promise.reject(Object.assign(new Error("blocked"), { name: "NotAllowedError" }));
    this.plays++;
    this.paused = false;
    this.ended = false;
    this.onplay?.();
    return Promise.resolve();
  }
  pause() {
    if (!this.paused) this.pauses++;
    this.paused = true;
  }
  // Test helpers.
  finish() {
    this.currentTime = this.duration;
    this.paused = true;
    this.ended = true;
    this.onended?.();
    this.listeners.ended?.forEach((f) => f());
  }
  fail() {
    this.onerror?.();
  }
}

const spoken: string[] = [];
class FakeUtterance {
  onstart: Listener | null = null;
  onend: Listener | null = null;
  onerror: Listener | null = null;
  onboundary: ((e: { name: string; charIndex: number }) => void) | null = null;
  lang = "";
  rate = 1;
  pitch = 1;
  volume = 1;
  voice: unknown = null;
  constructor(public text: string) {}
}
let current: FakeUtterance | null = null;
const synth = {
  speak: (u: FakeUtterance) => {
    spoken.push(u.text);
    current = u;
    u.onstart?.();
  },
  cancel: vi.fn(() => {
    const u = current;
    current = null;
    u?.onend?.();
  }),
  getVoices: () => [],
};

let Sound: typeof import("@/lib/gathering/sound").Sound;
let s: InstanceType<typeof Sound>;
const voice = () => (s as unknown as { voice: FakeAudio }).voice;
// Let promise callbacks run (timers are fake, so no setTimeout here).
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "setInterval", "clearTimeout", "clearInterval"] });
  FakeAudio.all = [];
  FakeAudio.block = false;
  spoken.length = 0;
  current = null;
  localStorage.clear();
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  vi.resetModules();
  ({ Sound } = await import("@/lib/gathering/sound"));
  s = new Sound();
  vi.advanceTimersByTime(1); // the autoplay check at start-up
  await vi.waitFor(() => expect(voice().src.startsWith("data:")).toBe(true));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("narrator lifecycle", () => {
  it("reads a screen's lines once, in order, with the right recordings", async () => {
    s.narrate("a", ["tb-dim", "tb-dive"]);
    expect(voice().src).toBe("/narration/tb-dim.mp3");
    expect(voice().plays).toBe(2); // the silent unlock, then the line
    s.narrate("a", ["tb-dim", "tb-dive"]); // the TV re-renders: same screen, no restart
    s.narrate("a", ["tb-dim", "tb-dive"]);
    expect(voice().plays).toBe(2);
    voice().finish();
    vi.advanceTimersByTime(400);
    expect(voice().src).toBe("/narration/tb-dive.mp3");
    expect(voice().plays).toBe(3);
  });

  it("a new screen stops the old line and starts its own", () => {
    s.narrate("a", ["tb-dim"]);
    voice().currentTime = 0.8;
    s.narrate("b", ["tb-orders"]);
    expect(voice().src).toBe("/narration/tb-orders.mp3");
    expect(s.spoken("tb-dim")).toBeNull();
  });

  it("changing the volume never stops, restarts or seeks the line", () => {
    s.narrate("a", ["tb-brief-open"]);
    voice().currentTime = 3.2;
    const plays = voice().plays;
    const pauses = voice().pauses;
    for (const v of [10, 55, 100, 0, 40]) s.set({ volume: v });
    expect(voice().plays).toBe(plays);
    expect(voice().pauses).toBe(pauses);
    expect(voice().src).toBe("/narration/tb-brief-open.mp3");
    expect(voice().currentTime).toBe(3.2);
    expect(voice().volume).toBeCloseTo(0.4);
  });

  it("mute pauses mid-line and unmute carries on from the same place", () => {
    s.narrate("a", ["tb-brief-open"]);
    voice().currentTime = 4.1;
    s.set({ muted: true });
    expect(voice().paused).toBe(true);
    expect(voice().src).toBe("/narration/tb-brief-open.mp3");
    const plays = voice().plays;
    s.set({ muted: false });
    expect(voice().plays).toBe(plays + 1);
    expect(voice().currentTime).toBe(4.1);
    expect(voice().src).toBe("/narration/tb-brief-open.mp3");
  });

  it("moving the slider while muted unmutes and resumes, without restarting", () => {
    s.narrate("a", ["tb-brief-open"]);
    voice().currentTime = 2;
    s.set({ muted: true });
    s.set({ volume: 30, muted: false });
    s.set({ volume: 35, muted: false });
    s.set({ volume: 40, muted: false });
    expect(voice().currentTime).toBe(2);
    expect(voice().paused).toBe(false);
    expect(voice().volume).toBeCloseTo(0.4);
  });

  it("narrator off pauses, on resumes from the same place", () => {
    s.narrate("a", ["tb-brief-open"]);
    voice().currentTime = 1.5;
    s.set({ narrator: false });
    expect(voice().paused).toBe(true);
    s.set({ narrator: true });
    expect(voice().paused).toBe(false);
    expect(voice().currentTime).toBe(1.5);
  });

  it("a screen that changes while muted starts from its beginning on unmute", () => {
    s.narrate("a", ["tb-dim"]);
    s.set({ muted: true });
    s.narrate("b", ["tb-orders"]);
    s.set({ muted: false });
    expect(voice().src).toBe("/narration/tb-orders.mp3");
    expect(voice().paused).toBe(false);
  });

  it("a one-off line waits for the screen's line and doesn't make it start again", () => {
    s.narrate("a", ["tb-watch-2"]);
    s.cue("tb-fixed");
    s.cue("tb-fixed"); // the same event twice: queued once
    expect(voice().src).toBe("/narration/tb-watch-2.mp3");
    s.narrate("a", ["tb-watch-2"]); // re-render
    voice().finish();
    vi.advanceTimersByTime(400);
    expect(voice().src).toBe("/narration/tb-fixed.mp3");
    voice().finish();
    vi.advanceTimersByTime(400);
    expect(voice().src).toBe("/narration/tb-fixed.mp3"); // nothing more, not the screen's line again
    expect(voice().paused).toBe(true);
  });

  it("one-off lines while muted are dropped, not played late", () => {
    s.set({ muted: true });
    s.cue("tb-air-low");
    s.set({ muted: false });
    expect(voice().src.startsWith("data:")).toBe(true);
  });

  it("a missing recording is read by the browser's voice, and says so", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    s.narrate("a", ["book-1"]);
    voice().fail();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("/narration/book-1.mp3"));
    expect(spoken).toEqual(["Before dinner, Lord Fenwick asks each guest to sign his visitors' book."]);
    // No word events from this voice: the caption lights the sentence, not a guessed word.
    expect(s.spoken("book-1")).toEqual({ from: 0, to: 11 });
    current?.onboundary?.({ name: "word", charIndex: 7 }); // "dinner,"
    expect(s.spoken("book-1")).toEqual({ word: 1 });
  });

  it("the browser's voice pauses and picks up at the same sentence", () => {
    s.narrate("a", ["intro-2"]);
    voice().fail();
    current?.onend?.();
    vi.advanceTimersByTime(400);
    expect(spoken).toHaveLength(2);
    s.set({ muted: true });
    expect(synth.cancel).toHaveBeenCalled();
    vi.advanceTimersByTime(1000); // the cancelled sentence's end event must not move it on
    expect(spoken).toHaveLength(2);
    s.set({ muted: false });
    expect(spoken).toHaveLength(3);
    expect(spoken[2]).toBe(spoken[1]);
  });

  it("a line blocked by the browser starts on the first click", async () => {
    FakeAudio.block = true;
    (s as unknown as { unlocked: boolean }).unlocked = false;
    s.narrate("a", ["tb-dim"]);
    await flush();
    expect(voice().paused).toBe(true);
    FakeAudio.block = false;
    window.dispatchEvent(new Event("pointerdown"));
    await flush();
    expect(voice().src).toBe("/narration/tb-dim.mp3");
    expect(voice().paused).toBe(false);
  });

  it("a blocked line asks the TV for a click, and the click clears it", async () => {
    FakeAudio.block = true;
    (s as unknown as { unlocked: boolean }).unlocked = false;
    s.narrate("tb_brief:0:tb-brief-open", ["tb-brief-open"]);
    await flush();
    expect(s.needsClick).toBe(true);
    FakeAudio.block = false;
    window.dispatchEvent(new Event("pointerdown"));
    await flush();
    expect(s.needsClick).toBe(false);
    expect(voice().src).toBe("/narration/tb-brief-open.mp3");
  });

  it("a screen that moves on by itself waits for the line being read, unless skipped", () => {
    const told = vi.fn();
    s.onNarration(told);
    s.narrate("beat-1", ["tb-brief-open"]);
    expect(s.mayMoveOn("tb-brief-open")).toBe(false);
    expect(s.mayMoveOn("tb-brief-air")).toBe(true);
    voice().finish();
    expect(s.mayMoveOn("tb-brief-open")).toBe(true);
    expect(told).toHaveBeenCalled();
    s.narrate("beat-2", ["tb-brief-air"]);
    s.stop(); // "Next" on the TV
    expect(s.mayMoveOn("tb-brief-air")).toBe(true);
    expect(voice().paused).toBe(true);
    s.narrate("beat-3", ["tb-brief-pairs"]);
    s.set({ muted: true }); // muted: the screen follows its own clock
    expect(s.mayMoveOn("tb-brief-pairs")).toBe(true);
  });

  it("captions follow the recording's word timings", () => {
    s.narrate("a", ["tb-brief-air"]);
    const t = WORD_TIMES["tb-brief-air"];
    voice().currentTime = t[5] + 0.02;
    expect(s.spoken("tb-brief-air")).toEqual({ word: 5 });
    voice().currentTime = t[9] + 0.02;
    expect(s.spoken("tb-brief-air")).toEqual({ word: 9 });
    expect(s.spoken("tb-dim")).toBeNull();
  });
});

describe("master volume", () => {
  it("sets the narrator, the music and the recorded effects from one slider", () => {
    s.set({ volume: 100 });
    s.setScene("lobby", "marlowe", false);
    vi.advanceTimersByTime(3000);
    const music = FakeAudio.all.filter((a) => a.src.includes("/audio/ambience.mp3"));
    const playing = music.find((a) => !a.paused)!;
    expect(playing.volume).toBeCloseTo(0.25, 2); // the music sits at a quarter of the master volume
    s.thunder();
    const fx = FakeAudio.all.find((a) => a.src.includes("/sfx/thunder.mp3"))!;
    expect(fx.volume).toBeCloseTo(0.8);

    s.set({ volume: 50 });
    vi.advanceTimersByTime(3000);
    expect(playing.volume).toBeCloseTo(0.125, 2);
    expect(fx.volume).toBeCloseTo(0.4); // an effect already playing follows the slider too

    s.narrate("a", ["gather"]);
    expect(voice().volume).toBeCloseTo(0.5);
    vi.advanceTimersByTime(3000);
    expect(playing.volume).toBeCloseTo(0.125 * 0.4, 2); // and the music dips under the narrator
    s.set({ volume: 20 });
    expect(voice().volume).toBeCloseTo(0.2);
  });

  it("mute silences all three and unmute brings them back", () => {
    s.set({ volume: 80 });
    s.setScene("lobby", "marlowe", false);
    vi.advanceTimersByTime(3000);
    const playing = FakeAudio.all.find((a) => a.src.includes("/audio/ambience.mp3") && !a.paused)!;
    s.narrate("a", ["gather"]);
    s.set({ muted: true });
    vi.advanceTimersByTime(3000);
    expect(s.level()).toBe(0);
    expect(playing.paused || playing.volume < 0.01).toBe(true);
    expect(voice().paused).toBe(true);
    s.thunder(); // effects don't start while muted
    expect(FakeAudio.all.some((a) => a.src.includes("/sfx/thunder.mp3"))).toBe(false);
    s.set({ muted: false });
    vi.advanceTimersByTime(3000);
    expect(voice().paused).toBe(false);
    expect(FakeAudio.all.some((a) => a.src.includes("/audio/ambience.mp3") && !a.paused && a.volume > 0.05)).toBe(true);
  });

  it("remembers the volume between pages, but starts unmuted with the narrator on", async () => {
    s.set({ volume: 35, muted: true, narrator: false, music: false });
    vi.resetModules();
    const { Sound: Again } = await import("@/lib/gathering/sound");
    const t = new Again();
    expect(t.settings.volume).toBe(35);
    expect(t.settings.music).toBe(false);
    // A Mute or "Narrator off" from an earlier game used to stick and silence the next one.
    expect(t.settings.muted).toBe(false);
    expect(t.settings.narrator).toBe(true);
  });
});

describe("the captain's radio (Trapped Below)", () => {
  // Just enough Web Audio for the radio filter. `state` is what the browser allows: Chrome keeps an
  // AudioContext "suspended" until the page itself is clicked, even where audio elements may autoplay.
  class FakeParam {
    value = 1;
    setValueAtTime() {}
    cancelScheduledValues() {}
    setTargetAtTime() {}
    exponentialRampToValueAtTime() {}
    linearRampToValueAtTime() {}
  }
  class FakeNode {
    gain = new FakeParam();
    frequency = new FakeParam();
    Q = new FakeParam();
    type = "";
    curve: Float32Array | null = null;
    connect<T>(n: T) {
      return n;
    }
  }
  class FakeContext {
    static state: AudioContextState = "suspended";
    get state() {
      return FakeContext.state;
    }
    currentTime = 0;
    destination = new FakeNode();
    resume() {
      return Promise.resolve();
    }
    createGain() {
      return new FakeNode();
    }
    createBiquadFilter() {
      return new FakeNode();
    }
    createWaveShaper() {
      return new FakeNode();
    }
    createMediaElementSource() {
      return new FakeNode();
    }
    createBufferSource() {
      return Object.assign(new FakeNode(), { buffer: null, loop: false, start() {}, stop() {} });
    }
    createBuffer() {
      return { getChannelData: () => new Float32Array(10) };
    }
  }
  const radio = () => (s as unknown as { radioVoice: FakeAudio }).radioVoice;

  beforeEach(() => {
    vi.stubGlobal("AudioContext", FakeContext);
  });

  it("while the browser hasn't started Web Audio, the captain plays straight through (not silently into it)", () => {
    FakeContext.state = "suspended";
    s.setRadio(true);
    s.narrate("a", ["tb-brief-open"]);
    expect(voice().src).toBe("/narration/tb-brief-open.mp3");
    expect(voice().paused).toBe(false);
    expect(radio().src.includes("tb-brief-open")).toBe(false);
  });

  it("once Web Audio runs, he goes through the radio, with the master volume in the radio's gain", () => {
    FakeContext.state = "running";
    s.setRadio(true);
    s.set({ volume: 60 });
    s.narrate("a", ["tb-brief-open"]);
    expect(radio().src).toBe("/narration/tb-brief-open.mp3");
    expect(radio().paused).toBe(false);
    expect(radio().volume).toBe(1);
    expect((s as unknown as { voiceGain: FakeNode }).voiceGain.gain.value).toBeCloseTo(0.6);
    expect(voice().paused).toBe(true);
    // Mute and unmute resume the same player at the same place.
    radio().currentTime = 2.5;
    s.set({ muted: true });
    expect(radio().paused).toBe(true);
    s.set({ muted: false });
    expect(radio().paused).toBe(false);
    expect(radio().currentTime).toBe(2.5);
  });

  it("if the radio player isn't allowed to play, the line plays straight through instead", async () => {
    FakeContext.state = "running";
    s.setRadio(true);
    radio().play = () => Promise.reject(Object.assign(new Error("blocked"), { name: "NotAllowedError" }));
    s.narrate("a", ["tb-dim"]);
    await flush();
    expect(voice().src).toBe("/narration/tb-dim.mp3");
    expect(voice().paused).toBe(false);
  });
});
