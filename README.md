# Kerf

A machine-shop game where every part is really cut. Clients send a blank and a weight limit; you
drill and mill it on the bench; Sculta (a Rust CAD engine compiled to WebAssembly) cuts the
solid and measures its weight and thinnest wall; your line carves every copy live, packs it and
ships it. Lighter parts earn a bonus per gram, more cutting costs machine time.

Nothing in the game is a drawn or modelled asset: Sculta builds every machine, belt, truck and
part in the browser when the page loads (30 models in under 200 ms of engine time).

Nothing is recorded either: the browser draws all 25 sound effects, the six machine sounds and
the music from oscillators and filtered noise when the page loads (about 100 ms). Music files
can replace the built-in piece: `notes/music-brief.md`.

## Run it

```sh
npm install
npm run dev          # http://localhost:4380/
npm run test:unit    # rules and geometry, with the real Sculta engine in Node
npm run test:e2e     # browser specs on the production build, laptop and phone sizes
E2E_LOOK=1 E2E_BASE_URL=http://localhost:4380 npx playwright test e2e/look   # screenshots for judging the look
E2E_BASE_URL=http://localhost:4380 npx playwright test e2e/listen --project=desktop   # every sound as a WAV, with loudness
E2E_BASE_URL=http://localhost:4380 npx playwright test e2e/play --project=desktop   # a bot plays a grown shop for three minutes
npm run build        # static site in dist/
```

## How to play

1. Open an order card. The bench shows the client's blank and their bolt holes (dashed rings).
2. Pick a tool and click the part: drills cut holes; with a mill, drag to cut pockets and slots.
   Mirror buttons cut both sides at once; "Repeat" cuts an even ring around the centre. Guide
   lines catch a cut that lines up with a bolt hole, the centre or another cut. Right-drag or
   two fingers turn the view. With the
   keyboard: Tab to the part, arrow keys aim (Shift for 5 mm), Enter cuts, Delete erases.
3. Get under the weight limit without any wall thinner than the minimum. The gauges show
   Sculta's measurement, the time per part (the slowest machine sets the pace) and the profit.
4. Make it on a line. Deliver on time for reputation; levels unlock the mill, bigger drills,
   more lines, harder metals and the foreman.
5. A client who was happy comes back with a repeat order: "Make again" under its card starts
   it with the cuts it had, without the bench. Once hired, the foreman does that for you.
6. The shop keeps working while Kerf is closed or its tab is hidden: at normal speed, for two
   hours at most. A dialog says what it delivered when you come back.
7. Keys: Space pauses and starts again; Escape closes the bench, the shop and "Settings";
   on the bench Ctrl+Z undoes and Ctrl+Shift+Z redoes. "Reset view" (shown once you move the
   camera) puts the whole shop back in view.
8. Sound starts with your first click. "Settings" (the gear) has the switches and the volume;
   M turns all sound off and on. Zoom in on a machine to hear it up close.

To hear every sound on its own, open http://localhost:4380/sounds.html on the dev server.

## Where things are

- `src/game/`: the rules as plain TypeScript (shapes, parts, orders, shop, line simulation).
- `src/sculta/`: the Web Worker that runs Sculta, its client, and `measure.ts`: how a part is
  weighed and its thinnest wall found (one rule for the browser and the unit tests).
- `src/models/`: Sculta scripts for every machine and the yard.
- `src/render/`: three.js scene, the factory and line views, the bench view.
- `src/ui/`: the interface over the floor and the bench panel.
- `src/sound/`: sound recipes, machine sounds, the music, and the player that mixes them.
- `e2e/game/plan.md`: the test plan; `e2e/look/`: screenshot runs for judging the look;
  `e2e/play/`: a bot that plays a grown shop; `e2e/README.md` says how each is run.
- `src/game/pacing.test.ts`: how fast a plain bot grows a shop, as a guard for changes to pay,
  times and prices.

## Licence

Kerf is free software under the GNU General Public License, version 3 or (at your option) any
later version: see `LICENSE`. It is built on Sculta (`sculta-3d`, GPL-3.0-or-later, by its own
authors), which the page sends to every visitor. The game's "Settings" links to this source.

## Deploy

`npm run deploy` runs the unit tests, builds, and puts `dist/` on Cloudflare as static files at
kerf.darrenseet.com (`wrangler.jsonc`). Run the browser suite first: `npm run test:e2e`.
