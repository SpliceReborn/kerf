# Browser specs

- `game/`: behaviour specs for the whole game, from `game/plan.md` (10 scenarios, not reviewed
  yet). Run: `npx playwright test e2e/game`.
- `look/`: not behaviour checks. They drive the game and save screenshots for judging the look.
  They are left out of `npm run test:e2e`. Run them against a dev server:
  `E2E_BASE_URL=http://localhost:4380 E2E_LOOK_DIR=<folder> npx playwright test e2e/look`.

Specs read the game through `window.kerf` (the state, and `benchPoint(x, y)`, which turns part
millimetres into page coordinates so a spec can drill at an exact spot).
