# The Gathering

"How well do you know your friends?" A party game for 3 to 6 players. One shared screen on a TV, phones as controllers. Everyone joins The Gathering, then the group picks a story to play together. Two stories are playable: **Murder at Marlowe Manor** (one of you is secretly the murderer, and everyone else has to work out who before it's too late) and **Trapped Below** (a submarine 400 m down, a saboteur aboard, and an air clock running out).

Live: **https://inf-2573-group-4.vercel.app** (it opens on the TV screen).

- `/` (also `/host`): the shared screen (the TV). Open it on a laptop connected to the TV. It also plays the music, the narrator and the sound effects. Sound is on by default; see [Sound on the TV](#sound-on-the-tv) for the one-time browser setting that lets it start without a click.
- `/play/CODE`: the phone. Scanning the QR code on the TV opens it and joins straight away.
- `/join`: for phones that can't scan: type the room code.

Phones and the laptop never talk to each other directly. Every action goes to Supabase, and Supabase Realtime tells each screen when something changed. Each screen then reloads what it is allowed to see. That is also how a phone recovers after a refresh or after the screen locks.

## What is in this repo

- **The repo root** is the current game (Next.js + Supabase). This is what runs and what Vercel deploys.
- **`research/`**: interview transcripts, interview synthesis, opportunity solution tree and product brainstorming.
- **`legacy/express-ai-gm/`**: the earlier Express + Socket.io version with the AI Game Master, casting quiz and secret chapters. Archived as-is, with its own README for running it.

## How a game works

1. **Join The Gathering.** Open the site on the laptop. It shows the title, a QR code, the address (`inf-2573-group-4.vercel.app/join`) and a room code (like `OAK47`). Every time the page loads it opens a new room with a new code. Each phone scans the QR code, which takes it straight in (or goes to `/join` and types the code into the five boxes), then types a **name** (up to 20 characters) and **what they look like** ("curly hair, round glasses, a big scarf"; "no glasses" or "no beard" leaves things out) and taps **Sketch my portrait**. A pen-and-ink portrait is drawn from it. They can change the description and sketch again (4 sketches each) and tap any earlier sketch to use it instead. Once they tap **I'm in** it appears on the TV, and **Change my name or portrait** takes them back until the host taps **We're in**. Each player also gets a colour automatically for their name tag. With 3 or more in, the host taps **We're in** (on the TV, or on the host's phone: the first player in is the host). Anyone who joined the room but didn't finish is left out of this gathering.
2. **Pick a story.** The TV becomes a full-screen story browser. Anyone can swipe on their phone (or use the arrows and thumbnails on the TV) and every screen follows, with the new story wiping in over the old one. Marlowe Manor brings rain, lightning and its music; Trapped Below has rising bubbles and its deep-water ambience. The host taps **Enter this story** to step in.
3. **Inside Marlowe Manor**, each player picks one of six detective portraits and answers **three questions** ("What's your most irrational fear?"). Players can shuffle to a different question but must answer to continue. Answers are private and final.
4. **Start the night** (on the TV, or on the host's phone: the first player to join gets host controls). Each phone opens a sealed envelope with its secret role: one **murderer**, everyone else **detectives**. The night starts once everyone has tapped **Got it**.
5. **Each round is an hour of the night** (nine o'clock to dawn). Everyone is split into pairs (a trio if odd), with new partners each round. Each pair goes to a room of the house and opens a **lock** together. Each lock needs both phones:
   - **Fuse box:** one phone sees the wires, the other has the manual.
   - **Charades** and **Sketch:** one phone sees what to act or draw, the other types the guess.
   - **Two truths and a lie:** one player tells three things about themselves, the others spot the lie. Every round, one pair gets this lock.
6. **Behind every lock is a torn note**, and each partner sees half. Every answer from the start is a note somewhere in the house; the murderer's say "the murderer" and everyone else's say "an innocent person". One pair finds one of the murderer's notes each round, while they last. Locks nobody opens keep their notes for later rounds.
7. **The murderer** has secret moves on their phone: **forge a note** once (a fake secret that turns up as one of theirs) and **strike someone** in even rounds. The person who was with the victim looks guilty.
8. **The meeting.** When time runs out (or the host calls it), everyone gathers. If a murderer's note turned up or someone died, the TV shows the notes and the group talks it through, then everyone **votes** on their phone (or skips). The TV counts the votes one mark at a time, then the verdict. If nothing turned up, there's no vote that round.
9. **Ghosts.** Killed or voted out players become ghosts: they still pair up and open locks, but can't vote.
10. **The end.** The detectives win by voting out the murderer. The murderer wins when only one detective is left. The TV then reveals whose every note was. **Play again** starts a new night with the same players and answers; **Choose another story** goes back to the story browser with the same group.

Every timer is 2 minutes (locks, discussion and vote). The host's phone can add a minute.

### Trapped Below

At any moment each player has one place to look. When the TV matters, phones go dark and show an arrow pointing up ("Eyes on the TV"). When a phone needs its player, it chimes, glows and shows **Your move**, and the TV's green tag says who should check their phone.

1. **How to play.** The captain explains the game over the intercom while a board on the TV fills in, one part per line: things break, air runs out, fix it in pairs, someone's lying. Phones stay dark. If **all** players tap **We know how to play**, it skips ahead.
2. **Seal the hatch.** Everyone presses and holds their bolt on their phone at the same time for 3 seconds. If anyone lets go early, the bolt clunks loose and they try again: nothing is lost. After two slips the captain counts them in.
3. **Dim the lights.** The TV asks the room to turn the lights down; the host taps **Lights are down. Dive.** The sub sinks to 412 m.
4. **Crew file.** Each phone picks a crew portrait, then answers four questions: a favourite colour (one of six wire colours), a number from 1 to 9, what they'd bring if trapped underwater for a week, and one deeper question from a bank (shuffle for another). The host taps **Hand out the orders**.
5. **Sealed orders.** Each phone unscrews a porthole to read its orders. With 4 or more players, one is the **saboteur**. With 3 it's co-op: survive four watches to reach the surface.
6. **Four watches.** The air clock (8:00 to start, the tank holds 10:00) runs during watches. Pairs (a trio if odd) each get a repair:
   - **Wires:** one phone has the panel (six wires and a code lock); the other has riddles about the panel holder ("Cut the wire in Maya's favourite colour", "The code is Maya's lucky number, then the number of letters in the first word of her answer to..."). A wrong restart costs 10 seconds.
   - **Who said it?:** the guide sees a question about the operator ("What would Theo bring?") and says a guess out loud. The operator sees everyone's answers, shuffled, but not the question, and presses the closest. Right: a full air bonus. Wrong: a little. The TV then shows whose answer it was.
   - A fix adds air (3 minutes a watch, shared across the pairs) and climbs toward the surface.
7. **All hands** after watches 1 to 3: **Sonar Morse** (one phone plays the signal as beeps, a flash and vibration; everyone else decodes it), **Ballast pipes** (each phone sees one row of a pipe map but turns the valves of another row), then a **Hull breach** (each phone has a job: shake to pump, blow into the microphone, hold the phone flat, or hold the hatch; the screen works too). Each adds a minute of air.
8. **The saboteur** can lie, slip on purpose, and once a watch **loosen a bolt** (a system fails at the start of the next watch: −0:30).
9. **Crew meeting** (with a saboteur): the air clock stops. The first fix of each watch recovers a log about the saboteur, built from their own crew file ("The saboteur's lucky number is 9."). The group talks, then votes on their phones. The wrong person in the airlock costs a minute of air; they keep repairing but can't vote.
10. **The end.** The crew wins by voting out the saboteur (or, in co-op, by surviving four watches). The saboteur wins if the air runs out, only one crew member is left, or they reach the surface undiscovered. The TV shows everyone's crew file. **Play again** deals new orders with the same crew files; **Choose another story** goes back to the browser.

Sound: the deep-water ambience loops all game. Each room of the sub has its own sound (made in the browser), on the TV and quietly on each phone. Hull creaks nudge the screen, breakdowns shake it, and a heartbeat starts when the air drops under 1:30. Phones vibrate rarely (Android only): a breakdown in your room, the air dropping low, and the sonar signal.

## Where things live

- **Database and rules:** [`supabase/migrations/0001_the_gathering.sql`](supabase/migrations/0001_the_gathering.sql). Every rule runs here: joining with a name and portrait, the story browser, pairing, locks, notes, the murderer's moves, votes and the ending. It also holds the charades and sketch words. To change the timers, change the `task_secs`, `talk_secs` and `vote_secs` defaults on `rooms`. Trapped Below has its own section near the end (`tb_*` tables and functions): the onboarding, crew files, repairs, emergencies, the air clock and the logs. Its timers are in `tb_start_watch` (150 s a watch), `tb_end_watch` (120 s an emergency), `tb_after_hands` (90 s to talk) and `tb_next` (60 s to vote); the starting air is `air_left` on `tb_games`.
- **Story and text:** [`lib/gathering/content.ts`](lib/gathering/content.ts). The list of stories (`STORIES`: title, art, colours, sky and music for each), the questions, the story for each hour, every narrated line, room names and the floor plan.
- **Trapped Below's text:** [`lib/gathering/trapped.ts`](lib/gathering/trapped.ts). The crew-file questions, the wire colours, the briefing's timing, the blueprint's rooms, Morse code, the pipes and every line the captain says.
- **Screens:** [`app/host/tv.tsx`](app/host/tv.tsx) (the TV) and [`app/play/[code]/phone.tsx`](app/play/[code]/phone.tsx) (the phone). Trapped Below's screens are in [`app/host/trapped.tsx`](app/host/trapped.tsx) and [`app/play/[code]/trapped.tsx`](app/play/[code]/trapped.tsx). Shared pieces (avatars, timer ring, floor plan, rain, bubbles) are in [`app/_ui/`](app/_ui). The design system is [`app/gathering.css`](app/gathering.css); Trapped Below's look (brass and steel, the rooms, the blueprint) is [`app/trapped.css`](app/trapped.css).
- **Sound:** [`lib/gathering/sound.ts`](lib/gathering/sound.ts). Music, narrator and sound effects, TV only. In Trapped Below the narrator is the captain, heard through a radio filter. [`lib/gathering/deep.ts`](lib/gathering/deep.ts): Trapped Below's room sounds, creaks, heartbeat and the phones' chime, made in the browser.
- **Images, music and narration:** [`public/`](public).
  - `public/figma/`: backgrounds, portraits, clue art and paper ephemera from the Figma design system.
  - `public/audio/ambience.mp3`: Marlowe Manor's music. It plays on the manor's page in the story browser and all night inside the story.
  - `public/audio/deep.mp3`: Trapped Below's deep-water ambience. It plays on its page in the story browser and all game inside the story, under the captain.
  - `public/trapped/`: Trapped Below's art: `bg/` (the rooms of the sub), `crew/` (the six crew portraits), `kit/` (brass and steel buttons, panels, the air tank, the porthole) and `sub.webp` (the blueprint).
  - Both loop by crossfading the end of the track into the start. Switching stories fades one out and the other in.
  - `public/narration/<line>.mp3`: the narrator (ElevenLabs, "Harry"). One file per line in `NARRATION` in `content.ts`. If a file is missing, the browser's own voice reads that line. Trapped Below's captain (ElevenLabs, "Oswald") is `tb-*.mp3`, one file per line in `TB_NARRATION` in `trapped.ts`.
  - `public/sfx/<name>.mp3` (optional): recorded sound effects (`thunder`, `lock`, `chime`, `scream`, `sting`, `gavel`, `bark`, `heartbeat`, `tick`). Without them, the sounds are synthesised in the browser.

## Privacy and server rules

- **Only the server writes.** Devices can only read rooms and the players in their own room. Every action (join, pick a portrait, answer, open a lock, forge, strike, vote, next) is a database function that checks the request first. Examples: only the TV or the host's phone can move the game on, only the lead in a pair can see what to act or draw, only the murderer can forge or strike, and ghosts can't vote.
- **Secrets stay on the server.** Who the murderer is, the notes, the lock answers and the votes are in tables no device can read. Each screen reads its own slice through `get_view()`: the TV gets the public picture, each phone also gets its own role, its side of its lock and its half of the note. Whose note was whose only comes out at the end.

- **Portraits are checked twice.** The description is checked against a word list on the phone and again on the server before anything is drawn, so nothing rude reaches the shared TV. A player can only save a pre-drawn portrait or one they uploaded themselves.
- **What is sent where.** The description goes to Cloudflare to be drawn (the name never does). The drawing is stored in a public Supabase Storage bucket so the TV can show it. Every drawing is also sent to PostHog AI observability (the description inside the prompt, plus the picture) so it can be evaluated; that is the only place a player's words reach PostHog. Other analytics never include the description.

## Character portraits

On the join screen each player describes what they look like and gets a portrait in the house style (pen and ink on old paper). It's free:

1. **Drawing:** [`app/api/portrait/route.ts`](app/api/portrait/route.ts) sends the description, wrapped in a fixed style prompt (`portraitPrompt` in [`lib/gathering/look.ts`](lib/gathering/look.ts)), to FLUX.1 schnell on **Cloudflare Workers AI's free plan**: 10,000 neurons a day, about 58 per portrait, so roughly 170 portraits a day. Past that Cloudflare refuses until midnight UTC; it never charges.
2. **Keeping the style:** the phone turns whatever comes back into ink on old paper with a hand-drawn border ([`lib/gathering/portrait.ts`](lib/gathering/portrait.ts)), then uploads it to the `portraits` bucket in Supabase Storage (about 70 KB each; the free plan has 1 GB).
3. **Limits:** 4 sketches per player, only while the room is joining (`use_draw` in the database). Every sketch stays on the phone (and survives a reload), so the player picks their favourite rather than losing earlier ones.
4. **Backup:** if Cloudflare isn't set up, is out of today's allowance or takes too long, the phone picks the closest pre-drawn portrait from [`public/portraits/`](public/portraits) by matching words (`LIBRARY` in `look.ts`). It never picks one with something the player ruled out, and prefers the right presentation. Add more drawings there, with their words, presentation and features (`has`) in `LIBRARY`, to make the backup better.

### How a description becomes a prompt

`readLook` and `portraitPrompt` in [`lib/gathering/look.ts`](lib/gathering/look.ts). The rules exist because FLUX has no negative prompt and draws every thing it reads, so "no glasses" puts glasses on:

- **Ruled out stays out.** "no glasses", "without a beard or moustache", "glasses: none", "beard-free", "I don't wear glasses" are cut from the text and replaced with a positive phrase ("both eyes fully visible", "clean-shaven"). The ruled-out word never reaches the model. This covers glasses, facial hair, hats, hair, jewellery, make-up, tattoos, freckles, wrinkles and headphones; anything else after "no" or "not" is simply dropped.
- **The style text names no features.** Before v3 it listed "glasses" and "facial hair", so nearly every portrait had both.
- **No hidden defaults, only counterweights.** If the player didn't say whether they're a woman, a man or neither, one is picked evenly from a seed that's stable per player (so redraws keep the same person). Without that, the model's "person" was nearly always a man. Where facial hair isn't mentioned, men and androgynous people are drawn "clean-shaven"; where glasses and eyes aren't mentioned, "eyes clearly visible".
- **Tests:** `npm test` runs [`lib/gathering/look.test.ts`](lib/gathering/look.test.ts). Add a case there whenever a description comes out wrong.

### Set up Cloudflare (once)

1. Make a free account at [dash.cloudflare.com](https://dash.cloudflare.com). No card is needed for the free plan.
2. Copy your **Account ID** (on the account home page, or under **Workers & Pages** on the right).
3. Go to **My Profile > API Tokens > Create Token**, use the **Workers AI** template, and create it. Copy the token.
4. In Vercel, add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (below), then redeploy.

Without them the game still works: every player gets a pre-drawn portrait.

### Evaluating the portraits (PostHog)

Each drawing is reported to PostHog as an `$ai_generation` ([`lib/gathering/observe.ts`](lib/gathering/observe.ts)), after the phone already has its answer: the full prompt, the picture, how long it took, any error, `prompt_version` (`PROMPT_VERSION` in `look.ts`), `steps`, and how the description was read: `presentation` (`woman`, `man`, `androgynous`), `presentation_from` (`said` or `seed`), `features_ruled_out` and `features_asked_for`. They show under **AI observability > Generations**, and the **Evaluations** tab scores them:

| Evaluation | Kind | Checks |
|---|---|---|
| Portrait was drawn | code (free) | Cloudflare returned a picture |
| Portrait matches the description | AI judge, 1–5 (pass is 4+) | each feature the player mentioned is in the picture |
| Portrait follows the house style | AI judge, pass/fail | thick black brush ink in the Figma avatars' caricature style, one person, cream or plain paper, no text or frame |

- **The judges need an AI key.** In PostHog, **Settings > AI observability > Bring your own key**, add a Gemini key (free from [Google AI Studio](https://aistudio.google.com/apikey)), then switch both judges on in the Evaluations tab.
- **To improve the model:** change `portraitPrompt` (or the model or `steps`), bump `PROMPT_VERSION`, play a few games, then compare the evaluation scores by `prompt_version`.

## Environment variables

| Name | Required | What it is |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | Supabase publishable key |
| `NEXT_PUBLIC_POSTHOG_KEY` | no | PostHog project API key. Without it, analytics is skipped. |
| `NEXT_PUBLIC_POSTHOG_HOST` | no | `https://us.i.posthog.com` (default) or `https://eu.i.posthog.com` |
| `FEEDBACK_URL` | no | "Give feedback" link on the TV's ending screen. Hidden if empty. |
| `NEXT_PUBLIC_SITE_URL` | no | Where the TV's QR code and "or go to" line send phones. Defaults to `https://inf-2573-group-4.vercel.app`. |
| `CLOUDFLARE_ACCOUNT_ID` | no | Cloudflare account for drawing portraits (see Character portraits). Server only. |
| `CLOUDFLARE_API_TOKEN` | no | Cloudflare API token with Workers AI permission. Server only: never prefix it with `NEXT_PUBLIC_`. |

### Analytics (PostHog)

PostHog records pageviews plus the events below. Every event has `screen` (`tv` or `phone`) and, once there is one, `room_id`. **Group events come from the TV only**, so each is counted once per room; phones only send what happens to that one player. No answers, names or other things players type are sent with these events (the portrait description goes only to AI observability, see Evaluating the portraits).

**Joining** (is it easy to get a group in?)

| Event | Sent by | When | Properties |
|---|---|---|---|
| `room_created` | TV | The TV opens a new lobby (every page load) | |
| `join_failed` | phone | A typed code is wrong, the room is full or already started | `error` |
| `portrait_drawn` | phone | A player taps **Sketch my portrait** (or sketches again) | `engine` (`ai`, `library` when Cloudflare failed, or `blocked`), `ms`, `reason`, `look_length` (never the words), `attempt` (1 to 4), `look_changed` (edited the description since the last sketch), `editing` (after **I'm in**) |
| `portrait_edit_opened` | phone | A player taps **Change my name or portrait** after joining | |
| `portrait_edited` | phone | They save the change | `sketches` (how many they made), `portrait` (`ai` or `library`) |
| `player_joined` | phone | A player sets their name and portrait (once; later changes are `portrait_edited`) | `join_method` (`qr` or `code`), `seconds_to_join`, `portrait` (`ai` or `library`) |
| `lobby_completed` | TV | The host taps **We're in** | `players`, `lobby_seconds` |
| `phone_rejoined` | phone | A refreshed or relocked phone comes back into its room | |

**Choosing a story** (which stories do groups want?)

| Event | Sent by | When | Properties |
|---|---|---|---|
| `story_viewed` | TV | A story comes on screen in the browser | `story` (`marlowe`, `station` for Trapped Below, or a Coming soon card), `playable` (false for Coming soon), `position`, `players` |
| `story_entered` | TV | The group steps into a story | `story`, `players`, `browse_seconds`, `stories_viewed` |

**Playing** (is the game fun, fair and the right length?)

| Event | Sent by | When | Properties |
|---|---|---|---|
| `answers_submitted` | phone | A player locks in their three answers | `shuffles` (questions skipped), `seconds` |
| `game_started` | TV | Roles are dealt | `story`, `players`, `setup_seconds` (portraits and questions) |
| `round_started` | TV | Each round (hour) starts | `round`, `players`, `pairs` |
| `lock_opened` | TV | A pair opens their lock | `lock_type` (`fuse`, `charade`, `sketch` or `lie`), `tries` (failed tries first), `seconds`, `players` |
| `round_ended` | TV | The search ends | `locks_opened`, `locks_total`, `timed_out`, `seconds`, `murderer_notes`, `death`, `meeting` (false = a quiet round, no vote) |
| `vote_revealed` | TV | The verdict is shown | `ejected`, `was_murderer`, `tie`, `votes_cast` |
| `onboarding_completed` | TV | Trapped Below: the hatch is sealed | `skipped` (everyone tapped "We know how to play"), `slips`, `seconds` |
| `repair_done` | TV | Trapped Below: a pair finishes a repair | `kind` (`wires` or `guide`), `result` (`ok`, or `half` for a wrong pick), `tries`, `seconds`, `round` |
| `emergency_done` | TV | Trapped Below: an all-hands emergency ends | `kind` (`sonar`, `pipes` or `leak`), `ok`, `tries`, `floods`, `seconds`, `round` |
| `game_ended` | TV | The ending | `story`, `outcome` (`detectives` or `murderer`), `rounds`, `minutes`, `locks_opened`, `survivors` |

**Coming back** (do groups want more?)

| Event | Sent by | When | Properties |
|---|---|---|---|
| `replay_chosen` | TV | From the ending, the host picks what's next | `choice` (`same_story` or `another_story`), `players` |
| `feedback_clicked` | TV | **Give feedback** on the ending screen | `outcome` |
| `game_abandoned` | TV | The TV is closed, reloaded or starts a new room while a group is still in it | `phase`, `round`, `players`, `in_game`, `minutes`, `how` (`closed` or `new_room`) |
| `action_failed` | phone | Anything a player tries is refused (name taken, no portrait yet, etc.) | `action`, `phase`, `error` |

Insights worth building in PostHog:

- **Group funnel:** `room_created → lobby_completed → story_entered → game_started → game_ended`. Where groups stop is the biggest thing to fix.
- **Joining:** median `seconds_to_join`, QR vs typed (`join_method`), and `join_failed` by `error`.
- **Portraits:** `portrait_drawn` by `engine`. Lots of `library` means Cloudflare's free allowance is running out or it's too slow (`ms`).
- **Story demand:** `story_viewed` by `story`. Views of the Coming soon cards show demand for more stories; `story_entered` by `story` compares Marlowe Manor and Trapped Below.
- **Trapped Below:** `onboarding_completed` (how often groups skip, how many slips), `repair_done` by `kind` (tries and seconds), `emergency_done` by `kind`, and `game_ended` with `story = station` by `outcome`, `air_left` and `fixes` to tune the air clock.
- **Balance:** `game_ended` by `outcome` (aim for close to 50/50), and `rounds` and `minutes` (aim for about 25 minutes). `vote_revealed` with `was_murderer` shows how often the group guesses right.
- **Lock difficulty:** `lock_opened` by `lock_type` with average `tries` and `seconds`, and `round_ended` with `locks_opened / locks_total` and `timed_out`.
- **Retention:** `replay_chosen` per `game_ended`, and `game_abandoned` by `phase` (where groups give up).
- **Friction:** `answers_submitted` `shuffles` (are the questions good?), `action_failed` by `error`, and `phone_rejoined` (how often phones drop out).

The game used to send other events that are no longer sent: `stories_opened` (now `lobby_completed`), `round_quiet` and `meeting_called` (now `round_ended`), plus `act_started`, `round_N_started`, `universe_*`, `vote_submitted`, `choice_auto_selected`, `icebreaker_answered` and `mystery_*` from the old versions. To hide them, go to **Data management > Events** in PostHog and mark them hidden.

On Vercel, changes to environment variables only apply after a redeploy (**Deployments**, then **...** next to the latest deployment, then **Redeploy**).

## Run it locally

You need Node.js 20 or newer.

1. Copy `.env.example` to `.env.local` and fill in the values. Find the Supabase ones in the Supabase dashboard under **Project Settings > API Keys**.
2. In the Supabase dashboard, open **Authentication > Sign In / Providers** and turn on **Allow anonymous sign-ins**.
3. Paste [`supabase/migrations/0001_the_gathering.sql`](supabase/migrations/0001_the_gathering.sql) into **SQL Editor** and click **Run**. It's one file for the whole game; run it again whenever it changes (this version adds the join and story-browser steps). On a project that ran the old Alternate Universes migrations, it removes those tables first (any old games are deleted). It's safe to run again.
4. Install and start the app:

```bash
npm install
npm run dev
```

### Test with real phones on the same Wi-Fi

`npm run dev` listens on every network interface, so other devices on your Wi-Fi can reach it. You need your laptop's local IP address. On a Mac, open **System Settings > Wi-Fi**, click **Details…** next to your network, and copy the **IP address**. You can also run this in Terminal:

```bash
ipconfig getifaddr en0
```

1. In `.env.local`, set `NEXT_PUBLIC_SITE_URL=http://<your IP>:3000` (for example `http://192.168.1.23:3000`) and restart `npm run dev`. Otherwise the QR code sends phones to the live Vercel site. Don't use `localhost`: on a phone that means the phone itself.
   Then open `http://localhost:3000` on the laptop.
2. Scan the QR code with each phone's camera.

University and guest Wi-Fi networks often block devices from talking to each other. In that case, test the deployed Vercel version instead.

## Sound on the TV

The music and narrator are on by default, but browsers don't let a website play sound until someone has clicked or pressed a key on the page, or the browser has been told to allow sound for that site. Do this once on the laptop that runs the TV, and sound then starts by itself every time:

- **Chrome or Edge:** open the site, click the icon left of the address, then **Site settings**, and set **Sound** to **Allow**.
- **Safari:** open the site, choose **Safari > Settings for inf-2573-group-4.vercel.app…**, and set **Auto-Play** to **Allow All Auto-Play**.
- **Firefox:** click the icon left of the address and set **Autoplay** to **Allow Audio and Video**.

Without it, sound starts on the first click or key press anywhere on the TV page (for example **We're in**), and any narration that was due is read then.

## Deploy to Vercel

Vercel redeploys automatically every time the `claude/lucid-heisenberg-cgg0ll` branch is pushed to GitHub.

First-time setup:

1. On [vercel.com](https://vercel.com), sign in with GitHub, click **Add New > Project**, and import the repository.
2. Before clicking Deploy, open **Environment Variables** and add the variables from the table above.
3. Click **Deploy**. Open `https://inf-2573-group-4.vercel.app` on the laptop. The QR code points to that address, so phones can join from any network. If the project lives at a different address, set `NEXT_PUBLIC_SITE_URL` to it.

## Test checklist

- [ ] Open the site. The title, a room code and a QR code appear. Scanning the QR code opens `inf-2573-group-4.vercel.app/play/CODE` and goes straight to the name step.
- [ ] Three or four phones join, each with a name and a description. **Sketch my portrait** shows a pen-and-ink portrait within a few seconds (or a pre-drawn one with a note if Cloudflare is busy), and a rude description is refused. "no glasses, no beard" gives neither. Editing the description and sketching again keeps the earlier sketch as a thumbnail you can tap. After **I'm in**, **Change my name or portrait** brings it all back. After **I'm in** the portraits appear on the TV without a refresh. **We're in** stays disabled until 3 are in. A phone that joined but didn't finish sees "Already started" after **We're in**.
- [ ] Swipe on a phone: the TV and every phone move to the next story with the wipe. On Marlowe Manor: rain, lightning and the manor's music. On Trapped Below: bubbles and the deep-water ambience, which keeps looping. Only the host's phone (or the TV) can enter.
- [ ] Enter Marlowe Manor. Each phone picks a portrait (a portrait someone else has is shown as taken) and answers three questions. **Start the night** stays disabled until everyone has answered.
- [ ] Start. Each phone opens its envelope: one murderer, the rest detectives. The narrator reads the prologue. The night starts once everyone taps **Got it**.
- [ ] Each pair sees the same room and lock. Open each lock type: the fuse box (wires on one phone, manual on the other), charades and sketch (only the lead sees the word; the sketch appears on the partner's phone), two truths and a lie (a wrong pick swaps roles).
- [ ] An opened lock shows each partner half of a torn note. The TV clicks and marks the lock opened.
- [ ] On the murderer's phone, forge a note. In round 2, strike someone. At the meeting the TV reports the death and the victim's phone says they're a ghost (no vote).
- [ ] Refresh a phone mid-round. It comes back as the same player on the same screen.
- [ ] Vote. The TV counts the votes one at a time, then **Reveal the verdict**. Vote out the murderer: the detectives win and the TV shows whose every note was.
- [ ] **Play again** starts a new night with the same players. **Choose another story** goes back to the story browser with the same group.
- [ ] Refresh the laptop. It opens a new room with a different code; phones join again. (A game already under way carries on for the phones, but the TV leaves it, so only refresh between games.)
- [ ] Optional: a 7th phone tries to join and sees "This game is full".
- [ ] Enter Trapped Below. The captain explains while the board fills in; phones show "Eyes on the TV". Three phones tap **We know how to play**: nothing happens; the fourth: it jumps to the hatch.
- [ ] Hold all bolts together for 3 seconds: sealed. Let one go early: it slips, nothing is lost.
- [ ] Dim the lights, dive (host's phone), fill in four crew files, hand out the orders, unscrew the portholes. With 4 players one phone says Saboteur.
- [ ] Watch 1: the air clock runs. Fix the wires (ask your partner) and a "Who said it?". The air goes up; a wrong restart costs 10 seconds.
- [ ] Sonar: the listener's phone beeps (and vibrates on Android); another phone types the word. Pipes: turn the valves of your row. Hull breach: shake, blow, level and hold until the water is gone.
- [ ] Meeting: a log about the saboteur, the air paused, then a vote. Vote out the saboteur: the crew wins and the TV shows every crew file. **Play again** and **Choose another story** both work.
