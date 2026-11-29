// Plays every narration recording in a real browser (Chromium through Playwright): each must load,
// decode, start, and play through to its end without an error. Run with `npm run test:audio`
// (needs Playwright with Chromium installed). Exits non-zero if any recording fails.
import { createReadStream, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const DIR = join(import.meta.dirname, "..", "public", "narration");
const files = readdirSync(DIR).filter((f) => f.endsWith(".mp3")).sort();

const server = createServer((req, res) => {
  const name = decodeURIComponent(req.url.slice(1));
  if (req.url === "/") {
    res.writeHead(200, { "content-type": "text/html" });
    return res.end("<!doctype html><title>narration</title>");
  }
  if (!files.includes(name)) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { "content-type": "audio/mpeg" });
  createReadStream(join(DIR, name)).pipe(res);
}).listen(0);
const port = server.address().port;

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
await page.goto(`http://localhost:${port}/`);
const results = await page.evaluate(async (names) => {
  const out = [];
  for (const name of names) {
    out.push(
      await new Promise((resolve) => {
        const a = new Audio(name);
        const t0 = performance.now();
        let started = false;
        const end = (ok, why) => resolve({ name, ok, why, duration: a.duration, played: a.currentTime, ms: Math.round(performance.now() - t0) });
        a.onplaying = () => (started = true);
        a.onended = () => end(started && a.currentTime >= a.duration - 0.05, started ? "" : "never started");
        a.onerror = () => end(false, `error ${a.error?.code}: ${a.error?.message ?? ""}`);
        setTimeout(() => end(false, `timed out at ${a.currentTime.toFixed(2)} of ${a.duration}`), 30000);
        a.playbackRate = 4;
        a.play().catch((e) => end(false, `play() refused: ${e.name}`));
      }),
    );
  }
  return out;
}, files);
await browser.close();
server.close();

let bad = 0;
for (const r of results) {
  if (!r.ok) bad++;
  console.log(`${r.ok ? "ok  " : "FAIL"} ${r.name.padEnd(22)} ${Number(r.duration).toFixed(2)} s${r.why ? `  ${r.why}` : ""}`);
}
console.log(`\n${results.length - bad} of ${results.length} recordings played through to the end.`);
process.exit(bad ? 1 : 0);
