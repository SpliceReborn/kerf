# Kerf: handoff

## Start here

**As of** 20 Dec 2026, 12:30: written during a session Darren left running while he was
out (he asked for rounds of improvements without waiting for him). Checked on the last code
commit, `ddabc20`: 4 speed checks and the play-through bot at both sizes. Checked on the
head of `main` (30 commits ahead of origin, nothing pushed): 58 unit tests, 99 browser runs
and one skipped (51 scenarios at laptop and phone sizes). The two scenarios added after
`ddabc20` (2.10, 2.11) changed no code. If the session went on, `git log` shows what is newer.

**State**
- Branch `main`. Everything after `df8922f` is unpushed.
- **Owed checks from the last handoff: done.** They found one real fault, now fixed (next).
- **Thin walls are measured exactly (`41a8962`, `d0a51eb`).** Sculta's wall analysis samples
  about 120 points; it showed "5.0 mm" for a 2 mm wall, and "Make" stayed enabled. The
  thinnest wall is now the smaller of that analysis and Sculta's exact distance between cuts.
- **Built since, each with plan scenarios and specs** (detail: `notes/kerf-notes.md`,
  "Added on 20 Dec 2026"):
  1. "Make again" under repeat orders; the shop works while Kerf is closed or hidden, two
     hours at most, and says what it delivered (`191440a`).
  2. Mk II and Mk III machines look different; the foreman has a desk and announces the jobs
     he starts; Redo; "Reset view"; a dot on "Shop"; Space and Escape (`bd82d37`).
  3. A progress panel behind the level; a screen that says why Kerf could not start; the
     "Start a new shop?" question asked in the page; an order open on the bench no longer
     expires under the player (`d0a51eb`).
  4. A play-through bot (`e2e/play`), which found two faults that are fixed (`5602e8d`).
  5. Two more parts (levers, tees); keys listed in "Settings"; "reduce motion" respected; a
     pacing check; a tip for the mill tools (`024bba9`, `86ef9d7`).
  6. The message for a new level names everything it brings; one line when only the board
     changed during time away (`561f8a6`, the commit after `8fa4a4d`).
  7. "Make again" and the foreman avoid orders that would be late (`0f50328`).
- **All four "ideas not started" of the last handoff are built.**
- **Faults found and fixed on the way** (each has a test now): the wall figure (above); the
  shop panel opening empty; the order proof's hole grid on half millimetres; an order
  expiring while open on the bench; the page waiting for ever when Sculta did not load; the
  whole shop washed out by haze on a phone with three lines; a slot mirrored onto itself
  across the centre line; two older look runs (`growth-capture`) that had been failing.
- **Faults of my own, caught by the checks and fixed the same session:** the level-up message
  lost its background for five commits (a shared class name, `8fa4a4d`); the first wall rule
  dropped walls between cuts through the edge (`d0a51eb`) and along long pockets (`0f50328`);
  the mill tip lay over the part and took its clicks (`7fc2148`, found by the bot).
- **A second reader went through the session's code** and found six more, fixed in
  `9307adc`: the time reckoned for an order ran 5 to 45 seconds short (so "in time" could
  be late; the formula is older than this session, its use for lateness is new); the foreman
  could take the order open on the bench; bench keys worked behind the "While you were away"
  dialog; a tab closed while hidden lost its hidden time; Space on "Keys" paused the shop;
  the progress panel lost its focus, and so its Escape, when a delivery redrew it.

**Decided for you while you were out** (each can be undone by reverting its commit)
- Wall figures on screen changed: the four holes of the first order show "4.0 mm" (was 5.0),
  two close holes show "2.0 mm" (was 2.2). Plan 2.1, 2.3, 5.8 changed to match. `41a8962`.
  `CLAUDE.md` still says "thinnest wall from its wall analysis": now incomplete, yours to edit.
- Time away: 30 seconds at least, two hours at most, at normal speed, also for a hidden tab
  (not while paused). When nothing was delivered there is no dialog, only one line that the
  board has changed. `191440a`.
- The "Repeat" word on a repeat order's card became a sign (two arrows), so the client's name
  fits; the order card's slot lifts on hover, not the card alone. `191440a`.
- The level, top left, became a button (it opens the progress panel). `d0a51eb`.
- "Start a new shop" no longer uses the browser's confirm box; plan 6.7 changed. `d0a51eb`.
- The hole grid behind "every order can be met" now sits on whole millimetres, as the bench
  does. New orders ask for slightly less weight off than before. `5602e8d`.
- Two new parts in the orders, levers (level 4) and tees (level 5): this changes which
  orders come up from level 4 on. `024bba9`.
- A repeat order now gets time in proportion to its four extra parts (it kept the first
  order's time). The foreman never starts an order that would be late. `0f50328`.
- The bench's "All 8 ready in ..." and "a minute" figures are a little lower than before:
  the time behind them is now the line's real time. `9307adc`.
- Time away never takes an order the player has drawn cuts for (it used to expire with its
  cuts while Kerf was closed), and the foreman leaves drafted orders alone. Orders without
  cuts still come and go. `ddabc20`.
- Space on a speed button pauses only on the speed already chosen; on the others it presses
  the button, so a keyboard player can still choose a speed. `ddabc20`.
- New plan scenarios, all `Reviewed: no`: 1.3, 1.4, 1.5, 1.6, 1.7, 2.7, 2.8, 2.9, 2.10, 2.11,
  3.2, 3.3, 3.4, 4.3, 4.4, 5.9, 6.11, 7.1, 7.2, 7.3, 8.1, 8.2. Changed: 2.1, 2.3, 5.8 (wall
  figures), 6.7. That is 22 new scenarios for you to read: the review in step 3 below has
  grown. 2.10 (drilling with the keyboard alone) tests keys that were already built.

**Not deployed**
- Everything. Waiting on Darren's go-ahead and the licence question below.

**Next steps, in order**
1. Darren plays it: `npm run dev`, http://localhost:4380/. Things to try: drill two holes
   close together (the wall figure), a repeat order's "Make again", close the tab for a
   minute with a line running, buy a Mk II drill, move the camera and "Reset view", click
   the level, open "Keys" in "Settings". Screenshots of every screen as it stood at the end
   of this session: `e2e-results/look-20-dec/` (91 pictures, laptop and phone; the folder is
   not in git). `E2E_LOOK=1 E2E_BASE_URL=http://localhost:4380 E2E_LOOK_DIR=<folder> npx
   playwright test e2e/look` makes them again (24 runs, under two minutes).
2. Darren listens: http://localhost:4380/sounds.html plays each sound alone; then five
   minutes of play. Adjust levels from what he says (how: kerf-notes, "Sound").
3. Review with Darren: the whole plan except section 5 scenarios 5.1 to 5.6 is `Reviewed: no`.
4. Ask Darren before pushing.
5. Darren's music: `notes/music-brief.md`.
6. Only when he says so: hosting for kerf.darrenseet.com and deploy.

**Waiting on Darren**
- His ears: the sounds and the built-in music.
- His verdict on the feel of the game (`e2e/performance/plan.md`, 1.5), still open.
- "Show the tour" and "Start a new shop" moved into "Settings" (5.7): his yes or no.
- The decisions listed above.
- Pushing.
- Deploying: `sculta-3d` is GPL-3.0; serving it publicly may oblige publishing the game's code
  under the same licence. Also whether Lyria's terms allow its music in a public game. His
  call, with qualified advice.

**Design check findings left standing (Darren's eye)**
- The coloured bar down the left side of the messages (`.toast`) and of the tour card
  (`.tour`) in `src/ui/style.css`: flagged by the design checker, left as it is. The bar's
  colour is how a message shows paid, late or refused.
- Recorded as intended in `.impeccable/config.json`: the sound board page uses the game's
  own paper colour.
- The paper colour itself (`#ebe8e1`, in `index.html` as the browser's theme colour and in
  `src/ui/style.css` as `--paper`): the design checker flags a cream page background as a
  habit. It is the game's drafting-paper look since the first commit, not a change of 20 Dec
  2026. Left as it is, with no exception recorded: keeping or changing the game's main
  colour is your call.

**Pacing, measured again**
- `src/game/pacing.test.ts`: level 2 at 5 game minutes, Line 2 at 16, level 5 at 43, level 7
  between 76 and 89. Which orders come up moves the late levels a lot (`kerf-notes`, "Pacing").

**Running**
- The dev server on port 4380 (started by this session; `/wrap` or closing the session stops
  it).

**History:** `notes/HANDOFF-kerf-history.md`. Facts between sessions: `notes/kerf-notes.md`.
