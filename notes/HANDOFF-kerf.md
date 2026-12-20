# Kerf: handoff

## Start here

**As of** 20 Dec 2026, evening. Darren came back, played, answered eight questions, gave
three points of feedback and left again with: "keep working non stop ... you can
expand/refine the game as you see fit. You own the codebase." In the evening he asked for
a push and a live deploy, and chose to go live with the source open. `git log` shows what
is newer than this note.

**State**
- Branch `main`, pushed (Darren asked on 20 Dec 2026, twice). Ask before pushing again.
- **Live at https://kerf.darrenseet.com** since the evening of 20 Dec 2026: `npm run deploy`
  (Cloudflare static files, `wrangler.jsonc`). Ask before each later deploy.
- **The source is public** at https://github.com/SpliceReborn/kerf under GPL-3.0-or-later
  (`LICENSE`), Darren's decision of 20 Dec 2026 after being told the usual reading of
  Sculta's licence and that this is not legal advice. "Settings" links to the source (plan
  6.12). Before the repository was made public its history was checked: no secrets, no
  private files, no client or company names; the commit address is the one already public in
  his other repositories. From now on nothing private goes in this repository, notes included.
- **Built after Darren played** (plan 2.12 to 2.20, detail in `notes/kerf-notes.md`, "Added on
  20 Dec 2026, after Darren played it"):
  1. Guide lines on the bench: a cut is caught when it lines up with a bolt hole, the centre
     or another cut; on round parts also the bolt circle and halfway between two bolts.
  2. "Repeat": one cut becomes an even ring around the centre, 2 to 12 copies. Erasing takes
     the copies along while "Repeat" or a "Mirror" is on.
  3. The brief: the bench quotes why the client wants the part lighter and says where cuts
     may go.
  4. The hint line says what the last cut earned and cost: "Last cut: +$1.15 and +0.6 s a
     part".
  5. A one-time note on the first round part points at "Repeat".
  6. "Guides" switches the guide lines off and on (key G; Alt held aims without them).
  7. On a touch screen a finger shows where the cut will land, can slide, and cuts on lifting.
  8. "Move" (key D) picks a cut up and puts it down elsewhere, with the guides at work.
- **A second reader went through this bench code** and found seven faults (one of them:
  erasing a ring could leave one hole behind). All are fixed, each with a test or spec
  (`kerf-notes`, same section).
- **Proved with the engine:** rings made with "Repeat" alone, with the two drills of a new
  shop, meet every flange order at levels 1 to 7.
- **Checks on this state:** named in the message of the newest commit that begins "Kerf:".

**What Darren decided on 20 Dec 2026** (asked one by one)
- Push the 31 commits: yes, done.
- Time away: keep, two hours at most.
- "Show the tour" and "Start a new shop" in "Settings": keep.
- Alignment help: both guide lines and "Repeat".
- The level as a button, the repeat sign, levers and tees, more time for repeat orders: keep.
- `CLAUDE.md`'s line on the thinnest wall: update it. Done.
- Balance paying a bonus on round parts (Sculta can measure the centre of weight): **not
  decided**. He chose "alignment tools first, decide later". Do not build it before he says.
- The two design-check findings (cream page, side bar on messages): he asked to see
  alternatives. They are made; the choice is still his (next steps, 1).

**Decided for you while you were out the second time** (each can be undone by reverting)
- **How strongly a guide catches the aim is a matter of feel, and yours to judge by hand.**
  It went through four rules in one day (`kerf-notes`, "The rule of the aim"). Now: a guide
  catches within 5 pixels (7 under a finger). The price: the spots just beside a guide need
  the guides off ("Guides", G, or Alt held), and a player who packs holes as closely as the
  walls allow may need that to meet a tight order. A weaker catch costs nothing but is hard
  to hit. Guides are on when a shop starts: also yours to say.
- Cuts can now sit off whole millimetres, to 0.001 mm.
- Only the centre, the bolt holes and the three cuts nearest the pointer give guides.
- On a phone the mill tools come after "Move" and "Erase" in the cutting tools, and a bar
  that scrolls fades at its far edge.
- A finger now cuts where it lifts, not where it first touched, and a slide no longer cancels
  the cut (lifting off the part does).
- Guides are green and unbroken, so they are not taken for the dashed rings.
- "Repeat" starts at the number of bolts on a round part, else at 2. Pockets repeat 2 or 4
  times, triangles 2, 3 or 6: other counts cut once, and the hint says so.
- On a phone the "Sculta 31.0 ms" line moved to just above the cutting tools, and the brief
  hides after the first cut and during the tour.
- Every client got one sentence of its own (18 sentences, `clients` in `src/game/orders.ts`):
  yours to reword.
- The words of the hint line were on screen without being in the plan; they are listed now
  (2.16), unchanged except the new "Last cut" line.
- The two "Mirror" buttons read "Mirror ↔" and "Mirror ↕" (both read "Mirror").
- New plan scenarios, all `Reviewed: no`: 2.12 to 2.20. With the 22 of the morning that is 31
  for you to read.

**Next steps, in order**
1. Darren chooses the look: open `e2e-results/look-20-dec/alternatives/index.html` in a
   browser (three page colours, three message styles, laptop and phone; the folder is not in
   git). `E2E_LOOK=1 E2E_BASE_URL=http://localhost:4380 E2E_LOOK_DIR=<folder> npx playwright
   test e2e/look/alternatives-capture.spec.ts` makes the pictures again. Whatever he keeps:
   record it in `.impeccable/config.json` so the checker stops raising it.
2. Darren plays the new bench: `npm run dev`, http://localhost:4380/. Round parts (flanges)
   come from level 1, among the first orders after the Halden Aero plate; on any part, move
   the pointer slowly across the line between two bolt holes and a green line shows.
3. Darren decides on balance (above).
4. Darren listens: http://localhost:4380/sounds.html, then five minutes of play.
5. Review with Darren: the whole plan except 5.1 to 5.6 is `Reviewed: no`.
6. Ask Darren before pushing or deploying again.
7. Darren's music: `notes/music-brief.md`. No music file is shipped today (the track list is
   empty; the music heard is made in the browser). Before a Lyria track goes live: whether
   Lyria's terms allow it in a public game.

**Waiting on Darren**
- The look (step 1), balance (step 3), his ears (step 4).
- His verdict on the feel of the game (`e2e/performance/plan.md`, 1.5), still open.
- If he wants certainty on the licence beyond the usual reading: qualified advice.

**Known limits**
- On a phone the cutting tools (ten of them) are always wider than the screen, and with
  "Repeat" on at 360 px so are the editing tools: both scroll sideways, with a fade at the
  far edge.
- Not checked on Windows or Linux: that holding Alt no longer opens the browser's menu.

**Pacing, measured in the morning**
- `src/game/pacing.test.ts`: level 2 at 5 game minutes, Line 2 at 16, level 5 at 43, level 7
  between 76 and 89. Which orders come up moves the late levels a lot (`kerf-notes`, "Pacing").

**Running**
- The dev server on port 4380 (started by this session; `/wrap` or closing the session stops
  it).

**History:** `notes/HANDOFF-kerf-history.md`. Facts between sessions: `notes/kerf-notes.md`.
