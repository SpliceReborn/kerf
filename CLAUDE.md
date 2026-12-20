# Kerf (kerf.darrenseet.com, local only for now)

A machine-shop game built on Sculta. Read `README.md` first; where things stand is in
`notes/HANDOFF-kerf.md` ("Start here").

## Rules

- Sculta is the point: player choices make real geometry, and money comes from what Sculta
  measures (weight from volume; thinnest wall as the smaller of its wall analysis and its exact
  distance between cuts, see `src/sculta/measure.ts`). Do not swap that for
  pre-made models or estimates.
- Keep Sculta behind the worker (`src/sculta/`), so models could later be baked at build time.
- Every order must be achievable with the tools of its level: `src/game/orders.test.ts` proves
  it with Sculta. Change the generator, run the tests.
- Words on screen come from `e2e/game/plan.md`. Change the plan first, then the spec, then the
  app. The plan is not reviewed yet.
- Model scripts must build in strict mode: `src/models/station-models.test.ts`.
- Naming: plain words, no abbreviations. Comments say why, in a line or two.

## Checks

- `npm run test:unit`, then `npm run test:e2e` (builds, serves on port 4382, Chrome with GPU).
- Look runs, for judging by eye: `E2E_BASE_URL=http://localhost:4380 npx playwright test e2e/look`.

## Live

- kerf.darrenseet.com, since 20 Dec 2026: `npm run deploy` (Cloudflare static files). Darren
  asked for this deploy; ask before each later one unless he says otherwise.
- The source is public under GPL-3.0-or-later (Darren's decision, 20 Dec 2026), because the
  page sends Sculta, which is under that licence. Nothing private goes in this repository.
