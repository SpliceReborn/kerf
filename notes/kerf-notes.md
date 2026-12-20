# Kerf: notes

Facts worth keeping between sessions. How to run and play: `README.md`.

## What works (19 Dec 2026)

- Sculta builds the whole factory in the browser at load: 23 models, 80 parts, about 8,200
  triangles, under 100 ms of engine time.
- Bench: 6 and 10 mm drills from the start; 16 mm drill, 24 mm hole saw, pocket, slot and
  isogrid (up and down) as unlocks; mirror left-right and top-bottom; undo; clear; keyboard
  aiming (arrow keys, Enter, Delete); a client drawing Sculta dimensions in four views.
- Sculta measures weight (volume times density) and thinnest wall on every change, about
  20 ms. A cut Sculta rejects is taken back with a message.
- Line: saw, drill, mill (optional per line), inspection arch, packing robot, tote, truck.
  Parts change shape at every plunge step; chips and sparks.
- Economy: stock bought for the whole order at the start; pay plus a bonus per gram under the
  limit; chips sold back at a third of stock price; late orders paid 60% and cost reputation.

- Guided tour (20 Dec 2026): eight cards from the welcome to the first payment, words in
  `e2e/game/plan.md` section 5. Where the player is decides the step; progress is kept as
  `tour-*` flags in `state.coached`. "Show the tour" (the ? button) starts it again.
- Speed (20 Dec 2026): the floor holds 60 fps on an M2 at full Retina size, 4 busy lines at 4x
  included; it ran at 20 before. Frames take about 11 ms (46 before).

## Sound (20 Dec 2026)

- Nothing is recorded. `src/sound/sound-recipes.ts` draws 25 short sounds with oscillators and
  filtered noise; the browser renders them all when the page loads (about 100 ms).
  `machine-loops.ts` holds six machine voices (saw, drill, mill, robot, truck, belt) that
  always run and are turned up and down. `music-score.ts` is the built-in music as rules.
- **Nobody has listened yet.** KAI cannot hear: the levels were set from loudness measurements
  (LUFS, from `e2e/listen`) and spectrum pictures. Treat every level as a first guess.
- To listen: `npm run dev`, then http://localhost:4380/sounds.html plays each sound alone.
- To change a level: `level` in a recipe, `loudness` in a machine design, `builtInLoudness` in
  `music.ts`. Then run `e2e/listen` and read `report.md`. Measured on 21 Dec 2026 with the levels
  as they are now (loudest 0.4 s, LUFS): payment -17.5 and level up -18.0, a bench cut -21.5
  (drill) and -20.2 (mill), one machine close up -26 to -27, a button tick -41.8; the music
  -26.0 over the whole piece; everything at once peaks at 0.79 of full scale.
- The floor is heard from where the camera looks (`floor-events.ts`, `hearing`): zooming in
  on a machine turns it up about 2.5 times, and it pans left or right with the screen.
  Several machines of one kind share one voice, so four lines cost the same as one.
- Sounds come from the game state each frame (`FloorWatcher`), as the picture does. The rules
  in `src/game/state.ts` know nothing about sound. `src/game/line-motion.ts` holds the phases
  of every machine; the line view and the sound both read it, so they cannot drift apart.
- While the bench is open the floor is heard dulled and quieter, as through a door.
- Music files replace the built-in piece: `notes/music-brief.md`.
- The sound choices are saved under `kerf-sound`, apart from the shop (`kerf-save`).
- A test browser plays sound without a click; a real one does not. Kerf makes its audio
  context on the first click or key press either way.

## Speed: what made it slow, and what keeps it fast

- N8AOPass draws the scene itself: a RenderPass before it drew everything twice (9 ms).
- Ambient occlusion at half resolution, quality Low, `transparencyAware` off: looks the same,
  saves about 25 ms. The transparent shadow plane made N8AO draw it a second time.
- The inspection arch's glass had real transmission, which redraws the scene (16 ms). Now plain
  see-through.
- No canvas antialiasing: frames go through the composer, which never used it (2.5 ms).
- `stage.ts` draws at most 1440 x 900 x 4 pixels, so a window bigger than 1440 x 900 points
  draws below 2x. When frames stay under 40 a second it steps down (fewer pixels, then no
  occlusion); a step that does not help is undone and not tried again, so a browser capped at
  30 fps ends at full quality. `window.kerf.drawingQuality()` shows where it is.
- Shaders of everything, and the bench's, are prepared behind the intro, with one hidden frame
  for the shadow pass: no stall when the first truck comes or the bench first opens.
- Shapes are freed when replaced (bench) or when a job leaves the line (`keepOnly`).
- The thin-wall finder and the order generator skip pairs of shapes too far apart to matter:
  47 ms to 4 ms per bench click with 30 cuts, 11 ms to 2 ms per new order. Results unchanged
  (a unit test compares with checking every pair).
- Order cards, line labels and gauges update in place, so a click never lands on a node being
  replaced and the gauge bars slide.

## Checks and what they prove

- `src/game/cutting.test.ts`: 200 random designs (all five blank shapes, repeated spots, cuts
  past the edge) cut cleanly in strict mode, finished and stage by stage.
- `src/game/orders.test.ts`: 49 orders across levels 1 to 7 and every metal can be met with a
  grid of 6 or 10 mm holes; each untouched blank meets its own minimum wall.
- `src/models/station-models.test.ts`: every factory model builds in strict mode.
- `e2e/game/plan.md`: 17 scenarios, passing on laptop and phone sizes; section 5 (the tour)
  reviewed by Darren on 20 Dec 2026.
- `e2e/performance/plan.md`: four speed checks, opt-in; they fail on the code before 20 Dec 2026
  (frames of 50 to 117 ms) and pass now.

## Pacing

A simple bot in Node (takes the first order, drills a hole grid, buys lines and metals when it
can), in game minutes at normal speed: level 2 at 5, Line 2 at about 15, level 5 at 40,
level 7 at 89, no late deliveries.

## Ideas not built

Visible differences between machine tiers; the foreman's work shown on the floor; a
one-tap repeat order on the board; progress while the game is closed.

## Known layout issue

- At 360 px wide (small phones) the top-right controls overlap the cash and level panel by
  19 px. It was 22 px before 20 Dec 2026; at 390 px and wider it is clear. To make room for
  "Show the tour", the Shop button shows only its bag on phones.

## Gotchas

- Sculta's GLB is Y-up: its (x, y, z) arrives in three.js as (x, z, -y).
- Sculta exports no texture coordinates; the belt gets planar ones in `model-library.ts`.
- The worker stops a job at the first failing step; `PartGeometryStore` marks failed keys
  and the line falls back to the finished shape.
- The Vite dev server reloads the page when files change, which can break a look run started
  at the same moment; run it again.
