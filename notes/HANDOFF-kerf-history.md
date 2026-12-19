# Kerf: handoff history

Older "Start here" sections, newest first.

## 20 Dec 2026: wrap after the speed work and the guided tour

**As of** 20 Dec 2026, wrap. Checked: git (`main` pushed to origin), 25 unit tests, 34 browser
runs (17 plan scenarios at laptop and phone sizes), 4 speed checks, running servers.

**State**
- Branch `main`, pushed to the private https://github.com/SpliceReborn/kerf (the repo's own
  credential helper signs in as SpliceReborn). 20 Dec 2026's work is commit `638f5a8`.
- Speed: the floor holds 60 fps on Darren's M2 at full Retina size (it was 20), the bench never
  stalls, graphics memory no longer grows. What did it: `notes/kerf-notes.md`, "Speed".
- Guided tour: eight steps from the welcome to the first payment, words in
  `e2e/game/plan.md` section 5 (reviewed by Darren), code in `src/ui/tour.ts`.

**Not deployed**
- Everything. Waiting on Darren's go-ahead and the licence question below.

**Next steps, in order**
1. Darren plays five minutes and says whether it feels smooth (`e2e/performance/plan.md`, 1.5).
2. His decision: keep the tour on step 5 until "Make" can be clicked (a part under the limit
   with a thin wall reaches step 6 while Make is greyed out). If yes: plan section 5 first,
   then `e2e/game/tour.spec.ts`, then `src/ui/tour.ts`.
3. Review `e2e/game/plan.md` sections 1 to 4 with him (all `Reviewed: no`).
4. Optional: the 19 px top-bar overlap at 360 px wide (`notes/kerf-notes.md`, "Known layout issue").
5. Only when he says so: hosting for kerf.darrenseet.com (Cloudflare static assets) and deploy.
6. After any rendering change: `npx playwright test e2e/performance --project=desktop`.

**Waiting on Darren**
- His verdict on the feel (step 1) and the step 6 decision (step 2).
- The review of plan sections 1 to 4.
- Deploying: `sculta-3d` is GPL-3.0; serving it publicly may oblige publishing the game's code
  under the same licence. His call, with qualified advice.

**Running**
- Nothing. Start the dev server with `npm run dev` (port 4380).

**History:** `notes/HANDOFF-kerf-history.md`. Facts between sessions: `notes/kerf-notes.md`.

## 19 Dec 2026: wrap after the first build

**As of** 19 Dec 2026, wrap. Checked: git (nothing unpushed), build, 24 unit tests, 20
browser runs (10 plan scenarios at laptop and phone sizes), running servers.

**State**
- Branch `main`, pushed to the private https://github.com/SpliceReborn/kerf (repo-local
  credential helper signs in as SpliceReborn).
- The whole game works locally: bench, line, shop, saves. Detail: `notes/kerf-notes.md`.
- Not deployed: no hosting is set up, and Darren said on 19 Dec 2026 not to deploy live yet.

**Not deployed**
- Everything. Waiting on Darren's go-ahead and the licence question below.

**Next steps, in order**
1. Run `npm run dev` and open http://localhost:4380/; get Darren's verdict on the idea and look.
2. Review `e2e/game/plan.md` with him (all 10 scenarios `Reviewed: no`).
3. Act on his feedback; run `npm run test:unit` and `npm run test:e2e` after each change.
4. Only when he says so: set up hosting for kerf.darrenseet.com (Cloudflare static assets, as
   decode does) and deploy.
5. Ideas not built, if he wants them: see "Ideas not built" in `notes/kerf-notes.md`.

**Waiting on Darren**
- His verdict after playing.
- The plan review.
- Deploying: `sculta-3d` is GPL-3.0; serving it publicly may oblige publishing the game's code
  under the same licence. His call, with qualified advice.

**Running**
- Nothing. Start the dev server with `npm run dev` (port 4380).

**History:** `notes/HANDOFF-kerf-history.md`

## 19 Dec 2026: first build (before the wrap)

Built 19 Dec 2026 from Darren's request: a business sim, mostly graphics, using Sculta,
"something crazy", local only. He delegated the idea and every decision.

Works now (`npm run dev`, http://localhost:4380/):
- Sculta builds the whole factory in the browser at load (23 models, under 100 ms engine time).
- The bench: drill, pocket, slot and isogrid tools, mirroring, undo, a client drawing that
  Sculta dimensions. Sculta measures weight and thinnest wall on every change (about 20 ms).
- The line: saw, drill, mill, inspection arch, packing robot, tote, truck. Parts change shape
  stage by stage as each cut lands; chips and sparks fly.
- Economy: stock bought per order, pay plus a bonus per gram under the limit, chips sold back,
  late orders paid 60%, reputation levels, shop with lines, machine tiers, tools and metals.
- Saves in the browser (localStorage); four speeds.
- Checks: 24 unit tests (several run Sculta in Node: 200 random designs on all five blank
  shapes cut cleanly; 49 orders across levels 1 to 7 and all metals can be met with drills
  alone), and 10 plan scenarios passing on laptop and phone sizes.
- Pacing, from a simple bot in Node (game minutes, normal speed): level 2 at 5, Line 2 at
  about 15, level 5 at 40, level 7 at 89, no late deliveries.

Still owed by Darren:
- Playing it and a verdict on the idea and the look.
- A review of `e2e/game/plan.md` (all scenarios are `Reviewed: no`).
- The deploy decision: `sculta-3d` is GPL-3.0; get advice before serving it publicly.

Ideas not built: sound, visible differences between machine tiers, the foreman's line
assignment shown on the floor, a repeat-order shortcut on the board, offline earnings.

Commits: none yet at that point (the repo was initialised, nothing committed).
