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

## Checks and what they prove

- `src/game/cutting.test.ts`: 200 random designs (all five blank shapes, repeated spots, cuts
  past the edge) cut cleanly in strict mode, finished and stage by stage.
- `src/game/orders.test.ts`: 49 orders across levels 1 to 7 and every metal can be met with a
  grid of 6 or 10 mm holes; each untouched blank meets its own minimum wall.
- `src/models/station-models.test.ts`: every factory model builds in strict mode.
- `e2e/game/plan.md`: 10 scenarios, passing on laptop and phone sizes; none reviewed.

## Pacing

A simple bot in Node (takes the first order, drills a hole grid, buys lines and metals when it
can), in game minutes at normal speed: level 2 at 5, Line 2 at about 15, level 5 at 40,
level 7 at 89, no late deliveries.

## Ideas not built

Sound; visible differences between machine tiers; the foreman's work shown on the floor; a
one-tap repeat order on the board; progress while the game is closed.

## Gotchas

- Sculta's GLB is Y-up: its (x, y, z) arrives in three.js as (x, z, -y).
- Sculta exports no texture coordinates; the belt gets planar ones in `model-library.ts`.
- The worker stops a job at the first failing step; `PartGeometryStore` marks failed keys
  and the line falls back to the finished shape.
- The Vite dev server reloads the page when files change, which can break a look run started
  at the same moment; run it again.
