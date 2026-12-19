# Kerf: handoff

## Start here

**As of** 20 Dec 2026, late: stopped in the middle because Darren had to shut down. Checked: git
(everything after `df8922f` is unpushed), the build (`npm run build` passes), nothing left
running. The last commit is built but its specs have **not** been run.

**State**
- Branch `main`. Everything after `df8922f` is unpushed: `472c0fd` (sound), `29d7ad7` (tour,
  bench, phone bar) and the handoff commits.
- **Sound, commit `472c0fd`: verified.** 33 unit tests, 52 browser runs (26 scenarios at laptop
  and phone sizes) and the 4 speed checks passed with it. 25 sound effects, six machine sounds
  and built-in music, all made in the browser; "Settings" (gear) panel; M key. Detail:
  `notes/kerf-notes.md`, "Sound". Plan: `e2e/game/plan.md` section 6.
- **Nobody has listened to it.** KAI cannot hear; levels come from loudness measurements.
- **Last commit: built, not tested.** Three changes:
  1. Tour stays on step 5 while "Make" is greyed out (plan 5.8, `e2e/game/tour.spec.ts`).
  2. The bench opens with the 10 mm drill and mirroring off (plan 2.6, `e2e/game/bench.spec.ts`).
  3. Phones: level shown as star and number, tighter top bar at 380 px and under, messages
     below the credit line (`src/ui/style.css`, `src/ui/floor-interface.ts`).

**Not deployed**
- Everything. Waiting on Darren's go-ahead and the licence question below.

**Next steps, in order**
1. Run the checks the last commit still owes: `npm run test:unit`, then `npm run test:e2e`.
   New and most likely to need a fix: 5.8 and 2.6. `opening.spec.ts` reads "Level 1", whose
   markup changed. If a spec and the plan disagree with the app, the plan decides.
   - Owed to the plan: the tour card "Not ready to make yet" (shown when "Make" is greyed out
     for a reason other than a thin wall: a split part, every line busy, too little cash) is
     on screen but not in `e2e/game/plan.md`. Add it under 5.8 or as 5.9, then its spec.
2. `npx playwright test e2e/performance --project=desktop` (four speed checks).
3. Look runs on a dev server (`npm run dev`, port 4380):
   `E2E_LOOK=1 E2E_BASE_URL=http://localhost:4380 E2E_LOOK_DIR=<folder> npx playwright test e2e/look`.
   - `growth-capture` failed at the start of this session ("A cut splits the part" on its
     brass order). Likely cause, not confirmed: mirroring stayed on from the order before and
     doubled every hole. The bench now opens with mirroring off: see whether it passes.
   - `settings-capture` saves the top bar at 360 px: check the cash panel and the controls no
     longer overlap. With six-digit cash they may still touch at 360 px.
4. Run the listen run again and correct the loudness figures in `notes/kerf-notes.md`
   ("Sound"): they were worked out from a run made before the last level changes.
   `E2E_BASE_URL=http://localhost:4380 E2E_LISTEN_DIR=<folder> npx playwright test e2e/listen --project=desktop`
5. Commit any fixes, then ask Darren before pushing.
6. Darren listens: `npm run dev`, then http://localhost:4380/sounds.html plays each sound
   alone; then five minutes of play. Adjust levels from what he says (how: kerf-notes, "Sound").
7. Darren's music: `notes/music-brief.md` says what to ask Lyria for and where the files go.
8. Review with Darren: plan sections 1 to 4 and 6, and scenarios 2.6, 5.7 and 5.8
   (all `Reviewed: no`).
9. Only when he says so: hosting for kerf.darrenseet.com and deploy.

**Waiting on Darren**
- His ears: whether the sounds and the built-in music are good enough, and which to change.
- His verdict on the feel of the game (`e2e/performance/plan.md`, 1.5), still open.
- "Show the tour" and "Start a new shop" moved into "Settings": 5.7, which he had reviewed,
  changed. His yes or no.
- The plan review above.
- Pushing the two commits.
- Deploying: `sculta-3d` is GPL-3.0; serving it publicly may oblige publishing the game's code
  under the same licence. Also whether Lyria's terms allow its music in a public game. His
  call, with qualified advice.

**Design check findings left standing (Darren's eye)**
- The design checker flags the coloured bar down the left side of the messages (`.toast`) and
  of the tour card (`.tour`) in `src/ui/style.css`. Both were there before 20 Dec 2026's
  work. The bar's colour is how a message shows paid, late or refused, so changing it is a
  change of look: decide with Darren, then run the specs and a look run.
- Recorded as intended in `.impeccable/config.json`: the sound board page (`sounds.html`) uses
  the game's own paper colour.

**Ideas not started**
- A one-tap "make again" on repeat orders; visible differences between machine tiers; the
  foreman's work shown on the floor; progress while the game is closed.

**Running**
- Nothing. Start the dev server with `npm run dev` (port 4380).

**History:** `notes/HANDOFF-kerf-history.md`. Facts between sessions: `notes/kerf-notes.md`.
