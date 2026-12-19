# Browser specs

- `game/`: behaviour specs for the whole game, from `game/plan.md` (17 scenarios; section 5,
  the guided tour, reviewed by Darren on 20 Dec 2026, the rest not yet). Run:
  `npx playwright test e2e/game`.
- `performance/`: speed checks from `performance/plan.md` (frames a second on the floor,
  stalls on the bench, graphics memory), reviewed by Darren on 20 Dec 2026. The targets are set
  for his M2 MacBook Air, so they are left out of `npm run test:e2e`. Run them on the
  production build: `npx playwright test e2e/performance --project=desktop`.
- `look/`: not behaviour checks. They drive the game and save screenshots for judging the look.
  They are left out of `npm run test:e2e`. Run them against a dev server:
  `E2E_BASE_URL=http://localhost:4380 E2E_LOOK_DIR=<folder> npx playwright test e2e/look`.

Specs read the game through `window.kerf`: the state; `benchPoint(x, y)`, which turns part
millimetres into page coordinates so a spec can drill at an exact spot; `graphicsMemory()`, the
shapes and textures each 3D view holds; and `drawingQuality()`, how finely the floor is drawn.

Every game scenario starts as a first visit, so the guided tour is on screen in all of them. It
never covers anything a spec clicks: keep it that way when moving things on screen.
