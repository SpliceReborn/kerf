# Kerf: handoff

## Start here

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
