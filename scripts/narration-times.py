#!/usr/bin/env python3
"""Re-make lib/gathering/captions.ts: when each word of every recorded narration line starts.

Each recording in public/narration/ is force-aligned with its line's text (lib/gathering/lines.ts)
using pocketsphinx, so the TV's captions light up the word actually being spoken.

    pip install pocketsphinx      # once; also needs ffmpeg and Node
    python3 scripts/narration-times.py

It stops with an error if a recording can't be aligned with its text (for example, it says different
words): fix the text or the recording, then run it again. Then run `npm test`.
"""
import json, os, re, subprocess, sys
from pocketsphinx import Decoder

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DIR = os.path.join(ROOT, "public", "narration")
OUT = os.path.join(ROOT, "lib", "gathering", "captions.ts")
# Words the speech model's dictionary doesn't have, with their sounds.
EXTRA = {"fenwick's": "F EH N W IH K S", "fenwick": "F EH N W IH K", "marlowe": "M AA R L OW"}

lines = json.loads(subprocess.run(
    ["npx", "tsx", "-e", 'import { LINES } from "./lib/gathering/lines"; console.log(JSON.stringify(LINES))'],
    cwd=ROOT, capture_output=True, text=True, check=True).stdout)

def words(text):
    return [w for w in (re.sub(r"[^a-z']", "", t.lower().replace("’", "'")) for t in text.split()) if w]

times = {}
for id, text in lines.items():
    path = os.path.join(DIR, id + ".mp3")
    if not os.path.exists(path):
        continue
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-ar", "16000", "-ac", "1", "-f", "s16le", "-"], capture_output=True, check=True).stdout
    ws = words(text)
    if len(ws) != len(text.split()):
        sys.exit(f"{id}: a word in the text has no letters; captions count words by spaces")
    d = Decoder(samprate=16000, bestpath=False)
    for w, sounds in EXTRA.items():
        if d.lookup_word(w) is None:
            d.add_word(w, sounds, True)
    unknown = [w for w in ws if d.lookup_word(w) is None]
    if unknown:
        sys.exit(f"{id}: add these words to EXTRA with their sounds: {unknown}")
    d.set_align_text(" ".join(ws))
    d.start_utt(); d.process_raw(raw, full_utt=True); d.end_utt()
    segs = [s for s in d.seg() if s.word not in ("<s>", "</s>", "<sil>", "[NOISE]")]
    if len(segs) != len(ws):
        sys.exit(f"{id}: couldn't align the recording with its text ({len(segs)} of {len(ws)} words)")
    times[id] = [round(s.start_frame / 100, 2) for s in segs]
    print(f"{id}: {len(ws)} words")

body = "\n".join(f'  "{k}": [{", ".join(str(x) for x in v)}],' for k, v in times.items())
with open(OUT, "w") as f:
    f.write(f"""// When each word of every recorded line starts, in seconds into its recording, so the TV's captions
// light up the word actually being spoken. One number per word of the line's text (split on spaces;
// the text is in lib/gathering/lines.ts). Made by scripts/narration-times.py, which force-aligns each
// recording in public/narration/ with its text. When a recording or its words change, run it again;
// tests/narration.test.ts fails if an entry doesn't match its line.
export const WORD_TIMES: Record<string, number[]> = {{
{body}
}};
""")
print(f"Wrote {OUT} ({len(times)} lines).")
