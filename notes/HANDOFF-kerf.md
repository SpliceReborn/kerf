# Kerf: handoff

## Start here

**As of** 20 Dec 2026, about 10:20: written during a session Darren left running while he was
out (he asked for rounds of improvements without waiting for him). Checked: git (`main`, 12
commits ahead of origin, nothing pushed), 43 unit tests, 74 browser runs (37 scenarios at
laptop and phone sizes), 4 speed checks. The session is still going: read the last commits
for anything newer than this page.

**State**
- Branch `main`. Everything after `df8922f` is unpushed.
- **Owed checks from the last handoff: done.** They found one real fault, now fixed (below).
- **Thin walls are measured exactly (`41a8962`).** Sculta's wall analysis samples about 120
  points; it showed "5.0 mm" for a 2 mm wall, and "Make" stayed enabled. The thinnest wall is
  now the smaller of that analysis and Sculta's exact distance between openings.
- **Built since, each with plan scenarios and specs** (detail: `notes/kerf-notes.md`,
  "Added on 20 Dec 2026"):
  1. "Make again" under repeat orders; the shop works while Kerf is closed or hidden, two
     hours at most, and says what it delivered (`191440a`).
  2. Mk II and Mk III machines look different; the foreman has a desk and announces the jobs
     he starts; Redo; "Reset view"; a dot on "Shop"; Space and Escape (`bd82d37`).
- **All four "ideas not started" of the last handoff are built.**

**Decided for you while you were out** (each can be undone by reverting its commit)
- Wall figures on screen changed: the four holes of the first order show "4.0 mm" (was 5.0),
  two close holes show "2.0 mm" (was 2.2). Plan 2.1, 2.3, 5.8 changed to match. `41a8962`.
  `CLAUDE.md` still says "thinnest wall from its wall analysis": now incomplete, yours to edit.
- Time away: 30 seconds at least, two hours at most, at normal speed, also for a hidden tab
  (not while paused). `191440a`.
- The "Repeat" word on a repeat order's card became a sign (two arrows), so the client's name
  fits. `191440a`.
- The order card no longer lifts on its own when hovered: its slot lifts, so "Make again"
  rises with it. `191440a`.
- New plan scenarios 1.3, 2.7, 3.2, 3.3, 4.3, 4.4, 5.9, 7.1, 7.2: all `Reviewed: no`.

**Not deployed**
- Everything. Waiting on Darren's go-ahead and the licence question below.

**Next steps, in order**
1. Darren plays it: `npm run dev`, http://localhost:4380/. Things to try: drill two holes
   close together (the wall figure), a repeat order's "Make again", close the tab for a
   minute with a line running, buy a Mk II drill, move the camera and "Reset view".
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

**Not measured again**
- Pacing (`notes/kerf-notes.md`, "Pacing"): the figures are from before "Make again" and
  time away, which both bring money in faster.

**Running**
- The dev server on port 4380 (started by this session; `/wrap` or closing the session stops
  it).

**History:** `notes/HANDOFF-kerf-history.md`. Facts between sessions: `notes/kerf-notes.md`.
