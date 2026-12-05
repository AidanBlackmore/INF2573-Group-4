# Project context

A short brief for anyone (or any AI session) picking up this project, so the background doesn't have to be rediscovered each time. The README covers how to run, deploy and test; this file covers what we're building, why, and how we work. Keep it up to date when the direction changes.

## What this is

**The Gathering** is a party game for a group in one room: a shared screen (a laptop on a TV) plus everyone's phones. The TV shows a QR code; phones scan it to join, pick a name and a colour, then the group browses **stories** together and picks one. Each story is its own game world. The tagline is "How well do you know your friends?": the games are built on what players reveal about themselves.

- **Course:** INF2573, Group 4. Repo: `AidanBlackmore/INF2573-Group-4`.
- **Live site:** https://the-gatheringg.vercel.app. The front page is the TV screen.
- **Design:** Figma file "Alternative Universe" (https://www.figma.com/design/B2zj8NNZnGIC4sfuUkCJyz/Alternative-Universe?node-id=159-2). Exported art is in `public/figma/`.
- **Demo:** an interactive HTML demo of the whole flow was built as a Claude artifact (https://claude.ai/artifact/7QkRaGpmPjU6zF775igHt9). The app was then built to match it.

### Stories

1. **Murder at Marlowe Manor** (playable). 1891, a storm, Lord Fenwick face-down in the trifle. One player is secretly the murderer. Rain, lightning, the manor music and a recorded narrator. 3–6 players, about 25 minutes.
2. **Trapped Below** (playable; was "Sabotage on Station Zero", and its story key is still `station`). A research submarine 412 m down, a saboteur aboard, an air clock running out. Always one saboteur, 3 to 6 players. The sub is the *Meridian*; the saboteur wants her to sink, and the air clock (fixes add air, breakdowns cost it) is the crew's time to find them. Prototyped first as a Claude artifact (https://claude.ai/artifact/Ljifein59CEf6rEGJMrbGC).
3. Two "Coming soon" placeholder cards.

The story list lives in `STORIES` in `lib/gathering/content.ts`. Its order matches `rooms.focus` in the database.

## Direction and goals

- The game should be **quick to start**: open the site on the TV, scan, play. No accounts, no app.
- **The TV is the stage, phones are private.** Secrets (roles, notes, lock answers) only ever appear on the phone they belong to.
- **Atmosphere matters:** music per story, narration, weather, animated transitions between stories, following the Figma design closely.
- **More stories over time.** Marlowe Manor and Trapped Below are playable, and story-viewing analytics are there to show which story to build next.
- **Instructions are short and say where.** Phone task screens all follow one layout (`Job`, `Ask`, `Fine` in `app/play/[code]/trapped.tsx`): one bold line ("Team up with Ben and figure out Cleo's answers"), the steps and small print behind a **How?** toggle (a staged job shows the current step instead), then the controls. Every repair is worded "Team up with X and figure out Y's …". TV steps are a few words each, marked Phone, TV or Talk. On-screen words can change freely; the captain's recorded lines (`lib/gathering/lines.ts`) can't without new recordings.
- **Say which device.** Every TV screen lists numbered steps marked Phone, TV or Talk, and a big banner says who should look at their phone. Explain each mechanic when it first appears (progressive disclosure), not all at once.
- **One place to look.** At any moment each player looks at either the TV or their phone, never both. Idle phones go dark and point up; phones that need you chime and glow ("Your move").
  - **Marlowe Manor and The Gathering** (`lib/gathering/focus.ts`): the TV shows a "<names>, check your phone" tag with what to do there (questions, secret role, lock, vote); phones that aren't needed show an "Eyes on the TV" bar; phones that start being needed flash "Your move" (and vibrate on Android). The story browser says "Swipe on any phone". **Trapped Below** does the same with `phoneFocus` in `app/host/trapped.tsx`.
- **Measure what matters** with PostHog (below): can groups get in, which stories they want, whether the game is balanced and the right length, where groups give up, and whether they play again.

## How a game flows

TV route `/` (also `/host`); phones use `/play/CODE` (QR link, joins straight away) or `/join` (type the code).

1. **Join** (`join` phase): every new TV tab creates a new room with a random code (e.g. `OAK47`). Reloading the same tab goes back to its room (kept in `sessionStorage`), so a refresh mid-game doesn't strand the phones; **New game** starts over. Phones join with a name (up to 20 characters) and a few words about what they look like, and get a pen-and-ink portrait drawn by Cloudflare Workers AI (free plan; a pre-drawn one if that fails). They get 4 sketches, keep every one to pick from, and can change their name or portrait until **We're in**. "No glasses"/"no beard" is respected, and nobody is drawn as a man (or with a beard or glasses) unless they say so: see README, "How a description becomes a prompt". Colours are given automatically. With 3+ in, the host taps **We're in**. The first player in is the host, and the TV can also press every host button. Unfinished joiners are dropped.
2. **Browse** (`browse`): a full-screen story browser. Anyone can swipe and every screen follows. Only the host or the TV can **Enter this story**.
3. **Marlowe Manor:**
   - **Guest book** (start of `lobby`): everyone signs with a finger on their phone (`book_sign`, stored in `players.signature`); names and signatures only appear once signed. When all have signed, the TV's quill writes the signatures into Lord Fenwick's visitors' book (distinct old pages flip past first), the book shuts and is sealed (the quill writes 2.25 times faster since December 3, 2026: `QUICK` in `guestbook.tsx`, `.gb-quick` in `guestbook.css`; shutting and sealing keep their pace), and the TV marks it closed (`book_done`, `rooms.book_at`; also the TV's **Skip**).
   - **Onboarding** (after the guest book): a 42-second intro on the TV laid out like Trapped Below's briefing, a scene from the game on each card in time with the narrator; it starts when the book closes. Every phone has **Skip**, and it skips once everyone has tapped it (`intro_skip`, `rooms.mskip`). then each phone offers a practice round ("Start practice" or "I know how to play"). New players get a practice round on their phone (under a minute): seven steps, each a spotlight and one short line, learning by doing (open, cut, vote, "Got it"), the rest moving on by themselves. One step lists all four partner locks (fuse box, charades, sketch, two truths and a lie) as what comes later with a partner; the clue step says it's a clue about the murder and the partner has the other half; it happens before the questions, so **Start the night** also waits for it. Remembered per room in `sessionStorage`.
   - **Portraits:** everyone keeps the portrait drawn when they joined, all game long (`picOf` in `app/_ui/bits.tsx`); there's no detective to pick. The six stock detectives (`/figma/av-N.jpg`) only stand in when a player has no drawing.
   - **`lobby`:** each player answers 3 questions from the question bank shared with Trapped Below (`lib/gathering/bank.ts`). They can shuffle any question for another, but must answer. Answers are final.
   - **`roles`:** a secret role arrives in an envelope: one murderer, the rest detectives.
   - **`tasks`:** rounds are hours of the night. Players pair up (a trio if odd) to open locks: fuse box, charades, sketch, or two truths and a lie. Behind each lock is a torn note, and each partner sees half. Every answer is a note somewhere in the house, and the murderer's notes are the clues.
   - **The murderer** can forge one note, and strike someone in even rounds.
   - **`discuss` / `meeting` / `tally` / `revealed`:** discussion and a vote when a clue or a body turned up; otherwise a `quiet` round.
   - **Ghosts** (killed or voted out) still open locks but can't vote.
   - **`ended`:** detectives win by voting out the murderer; the murderer wins when one detective is left.
4. **Trapped Below** (phases `tb_*`): how to play (the captain explains over seven cards, each with a scene from the game playing out in time with his recording: the dive, the air clock, a pair fixing wires on two phones, the ballast pipes, the sealed orders, the evidence board and vote, the two endings; all can skip), seal the hatch together (hold on every phone for 3 s, safe to fail), dim the lights and dive (the room fades to black), a practice round on each phone for new players ("Start practice" or "I know how to play": one watch in eight spotlit steps, as in Marlowe Manor: sealed orders, the five repairs listed as what comes later with a partner, one engine-room wire to cut, the air going up, the evidence board, a vote; front end only, remembered per room in `sessionStorage`; the crew file waits for it), crew file (four questions from the bank drawn for the game plus a 1–10 rating; anyone can shuffle any question for another; everyone keeps their joining portrait; the orders go out by themselves once everyone has filed), sealed orders (always one saboteur), four watches of repairs about a crewmate outside the pair, one per room: engine room wires (two banks tagged with the crew's answers, one tap cuts and moves on), oxygen bay (their real answer out of five), sonar (count pulses on both phones: someone's rating; say whose), torpedo room (load each crewmate's tube with their answer), crew quarters (their answer from the locker); all with an air clock. All-hands emergencies after watches 1, 2 and 3: identity check (whose file is it; the owner votes too, so nobody can spot them), the saboteur's riddle (one of their answers scrambled; everyone types it; letters revealed only on request, from the TV or the host's phone, in random places), then the ballast pipes or the hull breach (one or the other each game). Meetings at the evidence board (clues about the saboteur against every checked answer; only answers to the same question compare) and a vote ("Who is the saboteur?"; everyone votes, the saboteur too; the captain's recorded lines still say "the airlock"; the voted-out keep repairing as ghosts but can't vote). Catching the saboteur goes straight to the ending with everyone's crew file. The crew must catch the saboteur within four watches; the saboteur wins if the air runs out or they're still aboard after the fourth.
5. **Ending:** **Play again** keeps the same story; **Choose another story** goes back to the browser with the same group.

## Tech

- **Next.js 16 (app router) + React 19.** It differs from older Next: read `node_modules/next/dist/docs/` before writing Next code (see `AGENTS.md`). React compiler lint rules apply: no `Date.now()` or ref writes during render, and no synchronous setState in effects.
- **Supabase:** Postgres, anonymous auth, Realtime.
  - **One migration:** `supabase/migrations/0001_the_gathering.sql`, run by hand in the Supabase SQL Editor. Re-running it wipes games in progress.
  - **Security:** RLS everywhere. Clients only call SECURITY DEFINER RPCs.
  - **Views:** each screen reads its own slice through `get_view(room_id)`. The database is the source of truth, so screens reload on Realtime events, on waking up, and every 4 s.
- **Vercel:** deploys the `claude/lucid-heisenberg-cgg0ll` branch.
- **PostHog:** `posthog-js`, set up in `instrumentation-client.ts`. Only pageviews and our own events.
- **Fonts:** Jersey 15 (labels and headings; replaced Pixelify Sans) is self-hosted in `app/fonts/` and loaded twice in `app/layout.tsx`: 118% for The Gathering and Marlowe, plain for Trapped Below (`--pixel` is redefined under `[data-world="deep"]`). Literata for body, Kalam for handwriting.
- **Typing on phones:** the room code is one real `<input>` drawn as five boxes (`CodeBoxes` in `app/play/[code]/phone.tsx`), so backspace and paste work with every phone keyboard. Don't go back to one input per box: Android keyboards don't report backspace on an empty box. Keypads (the wire code lock) have a delete key.
- **Dark pages:** the viewport declares `colorScheme: "dark"` so phones' automatic dark mode doesn't recolour the site (it hid wire colours).

### Key files

| File | What |
|---|---|
| `app/host/tv.tsx` | TV screens, sound cues, TV analytics hook (`useAnalytics`) |
| `app/page.tsx` | Front page: renders the TV |
| `app/join/page.tsx` | Type-a-code page |
| `app/play/[code]/phone.tsx` | Phone screens, QR auto-join, code boxes, phone analytics |
| `app/_ui/` | Shared pieces: `bits.tsx` (avatars, tags, timer ring, `Line`), `house.tsx` (floor plan), `weather.tsx` (rain/dust/stars/bubbles canvas) |
| `app/gathering.css` | The design system |
| `lib/gathering/content.ts` | All story text: stories, questions, chapters, narration lines, rooms, locks |
| `lib/gathering/game.ts` | `View` types, `useGame` (live view), `act()` RPC helper, timers |
| `lib/gathering/sound.ts` | Music loops with crossfade, the narrator (recordings in `public/narration/`, browser voice fallback), synthesised sound effects |
| `lib/gathering/lines.ts`, `captions.ts` | Every narrated line (text = recording = caption), the unrecorded list, word timings |
| `tests/` | `npm test` (narration content, narrator lifecycle, master volume) and `npm run test:audio` (every recording played in Chromium) |
| `app/host/trapped.tsx` | Trapped Below on the TV: every `tb_*` screen, the blueprint, room backdrop, its sound and analytics hook (`useTrappedTv`) |
| `app/host/briefing.tsx` | Trapped Below's "How to play" scenes on the TV, one per briefing card, built from the game's own pieces (blueprint, phones, pipes, evidence board) and driven by seconds into the card |
| `app/play/[code]/trapped-practice.tsx` | Trapped Below's practice round on the phone, after the dive and before the crew file; uses Marlowe's spotlight (`Coach`, exported from `practice.tsx`) in the submarine's colours |
| `app/play/[code]/trapped.tsx` | Trapped Below on the phone: look-up screens, hatch, crew file, orders, the five repairs, emergencies (tilt sensor, hold and tap controls), vote |
| `app/trapped.css` | Trapped Below's look, scoped to `[data-world="deep"]` |
| `lib/gathering/trapped.ts` | Trapped Below's text: questions, briefing timing, captain's lines, rooms, evidence board columns, pipes |
| `lib/gathering/deep.ts` | Trapped Below's synthesised sounds (rooms, creaks, heartbeat, chime, Morse), `shake()` and `buzz()` |
| `lib/gathering/onboarding.ts` | Marlowe Manor's intro beats (text, art, timing) and the per-room "seen" flags |
| `app/play/[code]/practice.tsx` | Marlowe Manor on the phone before the questions: "Eyes on the TV", "Have you played before?", and the practice round with its spotlight (`Coach`) |
| `app/host/guestbook.tsx`, `app/guestbook.css` | Marlowe Manor's guest book on the TV: the 3D book (open, old pages flipping, signatures from the phones written in by a quill, close and seal); `guestbook.css` also has the phone's signing pad and the intro's scenes |
| `lib/gathering/bank.ts` | The question bank both stories ask from, the 1–10 ratings, short labels. The database's copy (`tb_bank()`, `tb_ratings()`, `tb_decoys()`) must change with it |
| `lib/gathering/focus.ts` | Marlowe Manor's "one place to look": who needs their phone in each phase, and what for |
| `lib/analytics.ts` | `track()`; adds `screen: tv/phone` |
| `lib/gathering/observe.ts` | Reports each portrait drawing to PostHog AI observability for evaluations |
| `app/api/portrait/route.ts` | Draws a portrait with Cloudflare Workers AI (needs `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) |
| `lib/gathering/look.ts`, `portrait.ts` | Reading a description (`readLook`: ruled-out features, presentation), the portrait prompt, word list, pre-drawn library matching; the phone's ink-on-paper clean-up and upload |
| `tests/look.test.ts` | Regression tests for descriptions and prompts: `npm test` |
| `supabase/migrations/0001_the_gathering.sql` | The whole database: tables, RLS, RPCs, game rules |

### Sound

- **On by default:** no sound toggle to turn on. The narrator starts on and unmuted every time the TV opens (only the volume, music and effects switches are remembered); a "Narrator off" or Mute used to stick between games.
  - **What browsers allow:** no sound on a page until it has had a click or key press, unless the site is allowed to play sound or Chrome trusts it from earlier visits (its media engagement score). No code can get round that. In Trapped Below nobody touches the TV, so on a fresh browser the captain is silent until the first click; the TV bar shows **Sound held by the browser** meanwhile (`sound().needsClick`), and every blocked line is read as soon as sound is allowed. The user does not want the TV to ask for a click (a "Click anywhere to start" screen was tried and removed on November 30, 2026).
  - **Zero clicks:** set the TV laptop's browser to allow sound for the site once (README, "Sound on the TV").
  - **Safari:** the first click also starts every audio element once (Safari needs that).
- **Narrator:** reads every `[data-line]` on the TV screen once per screen. One narrator (`sound()`), one list of lines (`LINES` in `lib/gathering/lines.ts`: each text is exactly what the recording says and what the caption shows). Mute and **Narrator off** pause it mid-word and resume there; the volume slider never restarts a line. The Marlowe intro and the Trapped Below briefing wait for the line being read (`useNarratedStep`). Lines that appear inside a screen that changes by itself (briefing cards, intro beats) are read straight away (a `MutationObserver` in `tv.tsx`); before November 30, 2026 they could start up to 4 s late. The briefing and intro scenes follow the recording's playback position (`useLineTime` in `app/host/briefing.tsx`, `sound().position()`). The README's **Narration** section explains adding a recording.
- **Captions:** every narrated line is captioned word by word (`Caption` in `app/_ui/bits.tsx`), TikTok style: the spoken word is highlighted, words still to come are dimmed. Recorded lines follow the playback position and `WORD_TIMES` (`lib/gathering/captions.ts`, made by `scripts/narration-times.py`); lines read by the browser's voice follow its word events, or light up the whole sentence when it reports none. `sound().spoken(id)` is the single source.
- **One-off lines** (`sound().cue()`: a repair fixed or failed, low air) wait for the line being read and never restart the screen's line. Before November 2026 they were cut off within a second.
- **Music:** ducks under the narrator and during lock solving.
- **Mute and volume (TV bar):** the slider is a master volume for everything the TV plays (music at a quarter of it, the narrator, effects, Trapped Below's room sounds and the captain's radio), applied live. Mute silences all of it at once, pauses the narrator mid-word and says **Muted** (red); unmuting carries on from the same word. Settings are saved per browser (`gathering:sound:v2`). Phones have their own quiet room sounds and vibration, not controlled by the TV.
- **"Look at your phone" on the TV:** Trapped Below's green banner (top right) and Marlowe's paper tag (bottom left) name who needs their phone right now and disappear as each person finishes.
- **Trapped Below:** its deep-water ambience (`public/audio/deep.mp3`) plays in the browser and all game. The narrator is the captain (`tb-*.mp3`) through a radio filter (Web Audio). Browsers only start Web Audio after a click on the page, and in Trapped Below nobody may touch the TV, so until it runs the captain plays straight through without the filter (`pickVoice` in `sound.ts`). Before November 29, 2026 he was silent in that case. Room sounds, creaks, the heartbeat and the phones' chime are made in the browser (`lib/gathering/deep.ts`).

## Analytics (PostHog)

- **Project:** "Default project", id 654207.
- **Dashboards:**
  - "The Gathering: game health" (https://us.posthog.com/project/654207/dashboard/2231394): the whole game, every story, charts split by `story_name`. The headline is a funnel counted **per room**: `room_created → lobby_completed → story_entered → game_started → game_ended`.
  - "The Gathering: Murder at Marlowe Manor" (https://us.posthog.com/project/654207/dashboard/2397465): the `marlowe_*` events.
  - "The Gathering: Trapped Below" (https://us.posthog.com/project/654207/dashboard/2397473): the `trapped_*` events, including the air clock.
- **Two layers of events:** game-wide events (`game_started`, `game_ended`, `replay_chosen`...) have the same names and core properties in every story (`story`, `story_name`, `winner` = `group`/`traitor`, `game_number`); story events start with `marlowe_` or `trapped_`. A new story should send the game-wide ones from `useAnalytics` in `app/host/tv.tsx` and its own prefixed ones from its own hook.
- **Who sends what:** group events come from the TV only, so each counts once per room; per-player events come from phones. Nothing players type is sent, except the portrait description: each drawing goes to PostHog AI observability (`lib/gathering/observe.ts`) as an `$ai_generation` so the **Evaluations** tab can score it (README, "Evaluating the portraits"). The two AI judges need a Gemini key added in PostHog (Bring your own key); the free "Portrait was drawn" check is on.
- **Events:** the full list and their properties are in the README (Analytics section).
- **Old events:** before November 2026 the story events had no prefix (`lock_opened`, `repair_done`...); that data stays under the old names. Events from the old "Alternate Universes" version (`universe_*`, `round_N_started`, `act_started`, `vote_submitted`, `choice_auto_selected`) are still in PostHog and not yet hidden.

## How we work (preferences)

- **Branches:**
  - Push straight to `claude/lucid-heisenberg-cgg0ll` (the deploy branch) unless told otherwise. No PR unless asked.
  - `claude/the-gathering` tracks the same work.
- **Demo-only requests** ("just for the demo") mean: change the artifact only, not the code or branches.
- **Testing:** test changes in a real browser before pushing, and say what was tested.
- **Database changes:** say clearly when the user must re-run the SQL in Supabase. They do it by hand.
- **PostHog:** commands may run without asking. `.claude/settings.local.json` allows them, and it's gitignored.

## Testing notes

A local harness was used during development. It lives outside the repo, so rebuild it if needed:

- **Database:** local Postgres 16 with a Supabase stub (auth schema, roles, `auth.uid()`) and the migration loaded.
- **Fake Supabase:** a small Node server that answers `/rest/v1/rpc/*` and table reads against that database.
- **App build:** build with `NEXT_PUBLIC_SUPABASE_URL` pointing at the fake server, then `next start -p 3100`.
- **Playwright:** scripts drive one TV and 4 phones through a whole game.
- **Fake drawing service:** set `CLOUDFLARE_API_BASE` to the fake server and have it log each prompt, to check what reaches the model without spending the free allowance.
- **Unit tests:** `npm test` (vitest) includes `tests/look.test.ts`, which covers how descriptions become prompts.

Things to know when testing:

- **Sound in tests:** Playwright turns off the browser's sound blocking and counts page loads as a click, so tests never see real autoplay rules. Imitate them with an init script that rejects `play()` with `NotAllowedError`:
  - **Chrome rule:** no sound until the page's first click.
  - **Safari rule:** an element plays only once a click has started it. This applies to Safari and to every iPhone/iPad browser.

  The narrator reuses one audio element, which a click starts once, for exactly this reason.
- **PostHog in tests:** PostHog drops headless browsers as bots. To capture events in tests, override `navigator.webdriver` and `userAgentData`.
- **Stopping processes:** don't use `pkill -f` or `pgrep -f`; they match their own shell. Kill by PID instead.

## Open items

- **Narration:** every line in both stories has a recording (`UNRECORDED` in `lib/gathering/lines.ts` is empty). A new line needs its recording and word timings: see the README's **Narration** steps.
- **Trapped Below narration:** every captain line has a recording. Captions follow each recording word by word from `WORD_TIMES` in `lib/gathering/captions.ts` (made by force-aligning the recording with its text). When a recording or its wording changes, re-make its entry there, and for a briefing line also update `BRIEF_BEATS`/`BRIEF_SECS` and `tb_brief_secs()` together.
- **Trapped Below with 3 players:** everyone is in the one trio, so each repair is about someone in it (a partner of the lead). Those repairs test honesty more than friendship.
- **Trapped Below: a player who leaves for good stalls the game.** The hatch, the crew file and the orders wait for everyone, with no timeout or way to drop a player. A reload or a phone that slept is fine (they come back to the same screen); a dead phone isn't. Needs a host "carry on without them" that removes the player cleanly.
- **Trapped Below:** the air numbers (8:00 start, 2:00 of repair air a watch since November 2026, +1:00 an emergency) need tuning from real games (see the Trapped Below dashboard: `trapped_game_ended` and `trapped_round_ended`).
- **Old PostHog events:** hide them (see Analytics).
- **The dashboard:** fills in once games are played on the live site.
