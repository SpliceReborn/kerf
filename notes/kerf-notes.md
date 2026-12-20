# Kerf: notes

Facts worth keeping between sessions. How to run and play: `README.md`.

## What works (19 Dec 2026)

- Sculta builds the whole factory in the browser at load: 30 models, 113 parts, about 10,900
  triangles, 90 to 180 ms of engine time (23 models and 8,200 triangles before 20 Dec 2026).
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

## Added on 20 Dec 2026, in the session after the sound work

- **Thin walls are measured exactly.** Sculta's wall analysis (`features().wall_thickness`)
  samples about 120 points and can miss a wall: it said 5.0 mm for a 2 mm wall between two
  holes once a third hole was added. The thinnest wall is now the smaller of that analysis
  and Sculta's exact distance, `clearance(a, b)`, between separate openings
  (`src/sculta/measure.ts`, one rule for the worker and the Node tests).
  `wallCheck` in `src/game/parts.ts` only chooses which pairs to ask about: the four thinnest
  walls by its own estimate, between two cuts or between a cut and the edge. It leaves out
  cuts that overlap (one opening) and a gap whose middle is already cut away (a hole drilled
  between two others, looked for along the whole wall: a hole through part of a long wall
  between two pockets leaves the rest standing). Cost for each bench click: about 4 ms in
  Sculta, and about 4 ms choosing the walls with 30 cuts (`parts.test.ts` times it).
  Known limit: for a cut that runs through the edge and also passes close to another stretch
  of edge, only the sampled analysis looks at that second wall.
  The project rule "thinnest wall from its wall analysis" in `CLAUDE.md` is now incomplete;
  the file is Darren's to change.
- **Make again.** A repeat order carries "Make again on Line N" under its card
  (`lineForRepeat`, `makeAgain` in `state.ts`; the foreman uses the same rule).
- **Time away.** `advanceWhileAway` runs the shop at normal speed for the time since the last
  save (`savedAt` in the save) or since the tab was hidden: 30 seconds at least, two hours at
  most (about 0.2 s to work through). A dialog reports deliveries. Nothing is worked through
  while paused in a hidden tab.
- **Saves.** `restoreGame` fills in fields added since the first release. Never raise
  `saveVersion` for a new optional field: that throws the player's shop away.
- **On the floor.** Mk II and Mk III drills and mills wear orange bands on the bridge (one
  pair, two pairs) and a kit on the head. The foreman's desk stands in front of Line 1 once
  hired; its lamp is green while a job the foreman started runs, and a message names the line.
- **Small helps.** Redo on the bench (Ctrl+Shift+Z, Ctrl+Y); "Reset view" once the camera is
  moved; a dot on "Shop" when something new can be bought (not during the tour); Space pauses
  and starts again; Escape closes the shop; the cash figure rolls to its new value; an order
  in its last minute on the board gets an orange bar.
- **An order open on the bench stays on the board** (`advance(state, seconds, heldOrderId)`):
  it used to expire under the player, with its cuts, and "Make" answered "Could not start:
  missing". It keeps at least a minute after the bench closes.
- **Progress panel.** The level, top left, is a button: it opens what the next three levels
  need and bring (`unlockedAtLevel`, `shapesNewAtLevel`) and the last five deliveries.
- **Starting cannot hang.** `src/ui/start-error.ts` replaces the opening title with the cause
  and a "Reload" button. A Sculta worker that fails to start now fails its jobs at once
  (`WorkerLane.onerror`); before, the page waited for ever at "0 models".
- **Dialogs.** "Start a new shop?" is asked in the page (`.modal-card`), not by the browser's
  confirm box; "Keep this shop" has the focus. The bench is a real modal: the floor behind is
  `inert` while it is open, focus moves into it, and goes back to the order's card on close.
  Dialogs are appended to `document.body`, outside the floor layer, or `inert` would catch them.
- **Cash figure.** The `<output>` named "Cash" holds the exact figure and is visually hidden;
  an `aria-hidden` copy rolls. Screen readers hear one figure per change, and specs read the
  exact one. No roll under "reduce motion".
- **Space** also pauses when the focus is on a speed button (the usual case after a click).
- **"Make again" and the foreman know about lateness.** `lineForRepeat` takes the idle line
  that finishes soonest (`secondsToMake`, the bench's own "All 8 ready in ..." reckoning) and
  says when even that line would be late: the button then reads "Late on Line 1: paid 60%"
  and still works; the foreman leaves such an order on the board. A repeat order gets time in
  proportion to its four extra parts (it used to keep the first order's time, so a chain of
  repeats ended up late, each costing a point of reputation).
- **The time reckoned for an order is true now.** `secondsToMake` (the bench's "All 8 ready
  in ...", and what decides "late") came out 5 to 45 seconds short: it counted 0.4 s between
  parts where the line needs 1.1 s for the next part to move up. It is now the first part's
  whole trip plus one turn of the slowest station for each part after it, and a test holds it
  between the line's real time and six seconds over. The bench's figures for "ready in" and
  "a minute" are a little less rosy than before.
- **The foreman leaves the order on the bench alone**, as the board does (`heldOrderId`), and
  any order with a draft.
- **Time away keeps drafted orders.** `advanceWhileAway` holds every order that had cuts drawn
  when the player left (`HeldOrders`): order and cuts are there on the return, with a minute
  to spare. During play a drafted order still leaves the board when its time is up, as before.
- **A tab closed while hidden** keeps the time since it was hidden: the save made on closing
  carries the time of hiding, not of closing.
- **Two more parts.** Levers (a large end with a bore, a small end with a pin hole) from
  level 4, tees from level 5 (`lever`, `tee` in `src/game/orders.ts`). The 140-order proof and
  the random-design test cover them.
- **A slot is one cut whichever end it was drawn from** (`cutKey` in `parts.ts`): with
  mirroring on, a slot across the centre line used to be placed twice, and Sculta refuses two
  identical cuts ("Sculta could not cut that there").
- **Reduce motion.** With the system setting on, the camera is put in place (no glide, no
  fly-in when a line starts) and the machines stand at once at the opening.
- **Keys** are listed in "Settings" (laptop only).
- **Haze follows the camera.** The fixed haze washed the shop out on a phone with three
  lines (the camera stands 5,000 cm away there). `stage.ts` now starts it at 2.1 times the
  viewing distance.
- **Look runs repaired.** `growth-capture` drilled a 6 mm hole grid with the 10 mm drill, and
  its triangles left a 0.5 mm wall that the old measurement let through.

## Added on 20 Dec 2026, after Darren played it

His three points: he could not tell what the holes are for, whether they may go anywhere, and
he wanted help lining holes up with the client's bolt holes.

- **Guide lines** (`src/game/alignment.ts`, plan 2.12, 2.13, 2.18). Drawn as unbroken green
  lines with a small cross at the aim (`BenchView.showAlignment`): the first version was
  dashed ink, which read as one more dashed keep-out ring.
- **The rule of the aim, and the three it replaced** (all on 20 Dec 2026). Two things must
  both hold: a hand can catch a guide and stay on it, and a click exactly on a whole
  millimetre lands there (the proof that every order can be met, and the bot, are made of
  such clicks).
  - Now: under a mouse or a finger the nearest guide within reach wins, unless the pointer is
    five times nearer to the whole millimetre than to the guide. The reach is a width on
    screen, 5 pixels (7 under a finger), kept between 0.6 and 1.2 mm (0.8 and 1.6): a flange
    is 4.8 pixels to the millimetre on a laptop and 2.3 on a phone. Once a guide holds the
    aim, a crossing on it within the same distance takes it. The arrow keys step whole
    millimetres and have no other way onto a guide: for them the nearest guide nearer than
    0.5 mm always wins. `alignment.test.ts`: a pointer on a whole millimetre lands on it, on
    every blank shape; walking round the bolt circle 0.2 mm off it, the aim is on the circle
    for more than 97% of the way; from 0.6 mm off, at more than nine spots in ten.
  - First (`fc9d669`): every guide within 0.8 mm won, and every cut gave guides: 73% of a
    flange with a dozen holes caught the aim.
  - Second (`1fe25b7`): fewer guides, same pull. With a careful player (each point of the
    proof grid aimed through the guides, a hole that leaves a thin wall not drilled) 17 of
    140 orders could not be met, two at level 1: the weight limits sit so close to what the
    grid removes that any pull costs holes (a pull of 0.2 mm still left 6 unmet).
  - Third (`582fb07`): a guide won only where it was nearer than the whole millimetre. No
    order lost, but a guide off whole millimetres was a band half a millimetre wide: 2 pixels
    on a laptop, 1 on a phone. Not catchable by hand.
  - What the rule now costs: the spots just beside a guide can only be had with the guides
    off ("Guides", G, or Alt held). In the logic a pointer exactly on a whole millimetre
    lands there, but a real pointer is true to a pixel (0.14 mm on a laptop plate, 0.43 mm on
    a phone flange), so on screen that does not hold near guides. The bot showed it the same
    evening: clicking the proof grid blind at phone size with the guides on, it could not get
    one titanium plate under its limit. The bot and the look runs that click that grid switch
    the guides off (`switchGuidesOff`); the proof that every order can be met
    (`orders.test.ts`) is for whole millimetres, which is what the bench gives with the
    guides off. "Repeat" needs no such care: rings made with it on the guides, with the 6 and
    10 mm drills alone, meet every flange order (`alignment.test.ts`, 30 seeds a level).
  - Open, and Darren's to judge by hand: whether guides should be on when a shop starts, and
    how strongly they should catch. A weaker catch costs nothing but is hard to hit; a
    stronger one is easy to hit and takes the spots beside it.
- **What gives a guide.** Always the centre lines. On a part whose bolts sit evenly on one
  circle (flanges): the bolt circle, a line from the centre through each bolt and one halfway
  between neighbours, starting 8 mm out. On other parts: the lines across and up through each
  bolt hole and halfway between neighbours. And the three cuts nearest the pointer, in the
  same way.
- **"Guides" (key G) and Alt** switch the guides off, to get the spot beside a guide or to
  hide the lines. The switch shows on a phone too.
- **A finger** (plan 2.19) shows the outline and the guides while it is down, can slide, and
  cuts where it lifts. Before, a tap cut at once and a slide of 3 mm cancelled it. Lifting
  off the part cancels without a refusal. Erasing still wants a tap: a slide of 3 mm erases
  nothing. The spec sends real touch events.
- **The tool bars on a phone** are wider than the screen and scroll sideways. Their far edge
  fades while there is more (`markScroll`), and the mill tools come last, so "Move" and
  "Erase" are in view at 360 px from the first order on.
- **A click no longer draws an outline at the centre.** A click or tap puts the keyboard's
  focus on the part, and the focus handler drew the keyboard's aim there (at the centre, with
  two guides since this session). It now does so only for `:focus-visible`.
- **Cuts are no longer always on whole millimetres.** Guide positions are kept to 0.001 mm.
  Two cuts nearer than 0.05 mm count as the same cut (`sameCut`); `cutKey` is only used by tests now.
  `alignment.test.ts` cuts 210 guided, mirrored and repeated designs with the real engine in
  strict mode, and a hole 0.18 mm from another.
- **"Repeat"** (plan 2.14): each cut is made N times, evenly around the centre of the blank's
  bounding box, 2 to 12, starting at the number of bolts on the bolt circle. Holes and slots
  turn freely. A pocket lies square to the part, so it repeats 2 or 4 times only; an isogrid
  triangle 2, 3 or 6 times. Other counts cut it once and the hint says so. Works together with
  both mirrors; copies that land on the same spot are made once. Copies that would touch a
  dashed ring or miss the part show red before the click and are left out; the hint then
  says how many were cut.
- **The brief** (plan 2.15): under the order's figures the bench quotes the client's reason
  for wanting the part lighter (one sentence per client, `clients` in `orders.ts`) and says
  where cuts may go.
  On a phone the brief shows until the first cut and not during the tour: with it the
  weight gauge's note fell below the fold.
- **"Move"** (plan 2.20, key D): press on a cut, drag, let go; with the keyboard Enter picks
  the cut under the aim up, the arrow keys move it, Enter puts it down, Escape puts it back.
  The guides work while it moves (the cut itself and its copies give none). A move is one
  step for "Undo". While a mirror or "Repeat" is on, the copies move too. The two "Mirror"
  buttons now read "Mirror ↔" and "Mirror ↕".
- **A second reader went through the bench code of this session** and found seven faults,
  all fixed, each with a test or spec now:
  1. Erasing one hole of a ring left another behind at 36 of 2,004 places on a flange: copies
     were matched by `cutKey`, and two copies 0.001 mm apart can round to different keys.
     Copies are matched by distance now (`sameCut` in `parts.ts`, under 0.05 mm), and the
     copies themselves are worked out in one place (`withCopies` in `alignment.ts`).
  2. A line from the centre that should lie on a centre line lay 0.001 mm off it (bolt
     positions are kept to 0.01 mm) and won; a mirrored ring there came out as eight holes,
     two pairs 0.002 mm apart. Such lines are left to the centre lines now, and the others
     are spaced evenly from one start.
  3. A pocket placed with one click landed on whole millimetres, not where its outline showed.
  4. After G, R, the count, X, V, a tool key or Alt, the outline was drawn again from the
     aimed point, not the pointer's, or not at all for an aim made with the arrow keys. The
     bench now keeps the last aim as the pointer or keys gave it (`lastAim`) and has one way
     to draw the outline again.
  5. "Last cut: ... s a part" took in a change of line.
  6. "N of M copies cut" stayed after Undo.
  7. The arrow keys could not reach a guide on a half millimetre. Such a guide is a stop of
     its own between the two whole millimetres now (`keyStep`).
  Also from that reading: the focus no longer gets lost when a count button switches itself
  off or "Repeat" hides the count; Alt no longer moves the focus to the browser's menu on
  Windows and Linux (not checked on those systems); the outline is not built again for a
  pointer move that lands on the same aim.
- **Erasing takes copies along** while a mirror or "Repeat" is on: the cuts erased are those
  the cut under the pointer would have been made with under the current settings.
- **The hint line says what the last cut did** (plan 2.16): "Last cut: +$1.15 and +0.6 s a
  part", or "Taken back: ..." after an undo or erase. Shown only when the design was under the
  weight limit before and after; otherwise the older lines show. The plan now lists every
  line the hint can show (they were on screen without being in the plan).
- **One-time notes on the bench are one mechanism now** (`tips` in `bench-panel.ts`): the
  mill note of plan 2.9 and a new one for the first round part, pointing at "Repeat" (2.17).
  One shows at a time, the mill note first; none during the tour.
- **On a phone the "Sculta 31.0 ms" line moved** from beside the editing tools to just above
  the cutting tools, bottom right: "Repeat" and its count need the width.
- **Colour and message alternatives**: `e2e/look/alternatives-capture.spec.ts` swaps page
  colours and message styles in the open page and saves pictures; the game itself is
  unchanged. `window.kerfTrialColours` (read in `src/render/materials.ts`) lets it colour the
  3D scenes too.

## Sound (20 Dec 2026)

- Nothing is recorded. `src/sound/sound-recipes.ts` draws 25 short sounds with oscillators and
  filtered noise; the browser renders them all when the page loads (about 100 ms).
  `machine-loops.ts` holds six machine voices (saw, drill, mill, robot, truck, belt) that
  always run and are turned up and down. `music-score.ts` is the built-in music as rules.
- **Nobody has listened yet.** KAI cannot hear: the levels were set from loudness measurements
  (LUFS, from `e2e/listen`) and spectrum pictures. Treat every level as a first guess.
- To listen: `npm run dev`, then http://localhost:4380/sounds.html plays each sound alone.
- To change a level: `level` in a recipe, `loudness` in a machine design, `builtInLoudness` in
  `music.ts`. Then run `e2e/listen` and read `report.md`. Measured on 20 Dec 2026 with the levels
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
- `e2e/game/plan.md`: 43 scenarios on 20 Dec 2026, passing on laptop and phone sizes;
  section 5 (the tour) reviewed by Darren on 20 Dec 2026, the rest not yet.
- `src/game/parts.test.ts`: the exact wall measurement (the three-hole case the sampled
  analysis misses, overlapping holes as one opening, a hole near and through the edge).
- `src/game/state.test.ts`: making again, time away and its cost, an older save still opening.
- `e2e/play/play-through.spec.ts` (run when asked for, by path): a bot starts from a level 6
  shop with $60,000, buys what it can, then for three minutes at four times speed takes
  orders, drills the hole grid, and makes repeat orders again. It fails on any console error
  or any order it cannot make. On 20 Dec 2026 it found two faults: the shop panel opened
  empty for a moment, and the hole grid of the order proof sat on half millimetres while the
  bench places cuts on whole ones (a hole could land 0.1 mm too close to a slanted edge).
  `E2E_PLAY_SECONDS` sets the length.
- `src/game/orders.test.ts` now proves 140 orders (20 at each level), with the exact wall
  measurement and the grid on whole millimetres.
- `src/game/alignment.test.ts`: where the aim lands near guides (plate and flange, pointer
  and keyboard), the copies "Repeat" makes, and 210 guided, mirrored and repeated designs on
  every blank shape cut by the real engine in strict mode; and how much of a part's face the
  guides catch.
- `e2e/game/plan.md`: 60 scenarios after the session of 20 Dec 2026 that followed Darren's
  play (2.12 to 2.20 added).
- `e2e/performance/plan.md`: four speed checks, opt-in; they fail on the code before 20 Dec 2026
  (frames of 50 to 117 ms) and pass now.

## Pacing

`src/game/pacing.test.ts` plays a plain bot for 150 game minutes at normal speed (it takes the
first order, drills the whole hole grid, makes repeat orders again, and buys lines, metals,
the sales desk and the foreman when it can; it never buys a mill or a faster machine).
Measured on 20 Dec 2026, with levers and tees in the orders: level 2 at 5 minutes, Line 2 at
16, level 5 at 43, the foreman at 86, level 7 at 76; 61 orders delivered, 2 of them late.
With 30 seconds on the bench for each new order, level 7 comes at 89. Before levers and tees
the same bot reached level 7 at 123: which orders come up moves the late levels a lot, so
read these as a range, not a promise. The test fails if level 2 takes over 10 minutes,
level 7 comes before 30 or after 150, or more than a tenth of the orders are late.
The figure of 89 minutes to level 7 noted on 19 Dec 2026 came from a bot that was not kept.

## Ideas not built

All four ideas listed here before 20 Dec 2026 are built (see "Added on 20 Dec 2026, in the session after the sound work").

## Known layout issue

- None at 360 px now: the look run of 20 Dec 2026 shows the cash panel and the controls clear
  of each other with "$600". With six-digit cash they may still touch at 360 px (not checked).

## Gotchas

- Two Playwright runs at the same time delete each other's trace files (one shared
  `test-results` folder): tests then fail with "ENOENT ... .trace". Run them one after another.
- The speed check "Opening the bench and cutting never stalls a frame", run on its own with
  `-g`, shows a 200 ms frame on any commit; run with the other three it passes. A busy
  machine fails the two floor checks as well. On 20 Dec 2026 all four passed on `c0025dc`
  once the machine was quiet.
- A real pointer is true to a pixel, 0.14 to 0.43 mm on the bench: a spec that needs an exact
  whole millimetre near a guide must not rely on the click landing exactly.
- Sculta's GLB is Y-up: its (x, y, z) arrives in three.js as (x, z, -y).
- Sculta exports no texture coordinates; the belt gets planar ones in `model-library.ts`.
- The worker stops a job at the first failing step; `PartGeometryStore` marks failed keys
  and the line falls back to the finished shape.
- The Vite dev server reloads the page when files change, which can break a look run started
  at the same moment; run it again.
