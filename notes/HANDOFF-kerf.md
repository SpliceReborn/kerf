# Kerf: handoff

## Start here

**As of** 20 Dec 2026, wrap. Checked: git (`main` level with origin at `ece5b58`, nobody else
pushed), 25 unit tests, 34 browser runs (17 plan scenarios at laptop and phone sizes), 4 speed
checks, running servers.

**State**
- Branch `main`, head `ece5b58`. All of 20 Dec 2026's work is uncommitted, waiting for
  Darren's yes to commit and push.
- Speed: the floor holds 60 fps on Darren's M2 at full Retina size (it was 20), the bench never
  stalls, graphics memory no longer grows. What did it: `notes/kerf-notes.md`, "Speed".
- Guided tour: eight steps from the welcome to the first payment, words in
  `e2e/game/plan.md` section 5 (reviewed by Darren), code in `src/ui/tour.ts`.

**Not pushed**
- Everything from 20 Dec 2026: done and checked, waiting for Darren's yes.

**Not deployed**
- Everything. Waiting on Darren's go-ahead and the licence question below.

**Next steps, in order**
1. After his yes: commit the work on `main` and push to SpliceReborn/kerf (the repo's own
   credential helper signs in as SpliceReborn).
2. Darren plays five minutes and says whether it feels smooth (`e2e/performance/plan.md`, 1.5).
3. His decision: keep the tour on step 5 until "Make" can be clicked (a part under the limit
   with a thin wall reaches step 6 while Make is greyed out). If yes: plan section 5 first,
   then `e2e/game/tour.spec.ts`, then `src/ui/tour.ts`.
4. Review `e2e/game/plan.md` sections 1 to 4 with him (all `Reviewed: no`).
5. Optional: the 19 px top-bar overlap at 360 px wide (`notes/kerf-notes.md`, "Known layout issue").
6. Only when he says so: hosting for kerf.darrenseet.com (Cloudflare static assets) and deploy.
7. After any rendering change: `npx playwright test e2e/performance --project=desktop`.

**Waiting on Darren**
- Yes to commit and push.
- His verdict on the feel (step 2) and the step 6 decision (step 3).
- The review of plan sections 1 to 4.
- Deploying: `sculta-3d` is GPL-3.0; serving it publicly may oblige publishing the game's code
  under the same licence. His call, with qualified advice.

**Running**
- Nothing. Start the dev server with `npm run dev` (port 4380).

**History:** `notes/HANDOFF-kerf-history.md`. Facts between sessions: `notes/kerf-notes.md`.
