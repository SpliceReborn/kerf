# Kerf: handoff history

Older "Start here" sections, newest first.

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
