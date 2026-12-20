# Kerf: test plan

The machine-shop game at kerf.darrenseet.com (local for now): opening, the design bench,
production and payment, the shop, the guided tour, sound and settings, keys and the view, and
progress. Darren delegated the design on 19 Dec 2026, so these scenarios record KAI's design
decisions. Darren reviewed section 5 on 20 Dec 2026 (5.7 changed, and 5.8 and 5.9 were added
after that); sections 1 to 4 and 6 to 8 are not reviewed yet.
Wall figures changed on 20 Dec 2026 (2.1, 2.3, 5.8): the thinnest wall is now the smaller of
Sculta's sampled wall analysis and Sculta's exact distance between openings, because the
sampled analysis alone showed "5.0 mm" for a 2 mm wall.
The specs in this folder automate them.

- **Project:** Kerf
- **Opened from:** http://localhost:4380/ (dev server) or the preview build the specs serve
- **Roles:** none: one player, no sign-in
- **Out of scope here:** the order generator, pricing and line timing rules (unit tests in
  `src/game/*.test.ts`), how the game looks (judged by eye from `e2e/look` screenshots), and
  how smoothly it runs (`e2e/performance/plan.md`)

## 1. Opening

- **Related to:** First visit

### 1.1 A first visit builds the factory and offers one order to start with

- **Source:** design decision, delegated by Darren 19 Dec 2026
- **Starting state:** a browser that has never opened Kerf
- **Writes data:** No
- **Automated:** `opening.spec.ts`
- **Reviewed:** no

**Steps**

1. Open Kerf.
   - Expected: the title "KERF" shows while Sculta builds the factory, then fades away
2. Look at the top left and the order board.
   - Expected: "Cash" shows "$600" and the reputation shows "Level 1"
   - Expected: the board titled "Orders" holds one order, from "Halden Aero", for 8 plates
   - Expected: the tour starts with "Step 1 of 8" and "Welcome to Kerf" (section 5)

**Expected**

- A line of credit names how many models Sculta built in the browser, for example
  "30 models, 113 parts, 10,932 triangles: built by Sculta in your browser"

### 1.2 Coming back finds the shop as it was left

- **Source:** design decision, delegated by Darren 19 Dec 2026
- **Starting state:** a browser that has never opened Kerf
- **Writes data:** No
- **Automated:** `opening.spec.ts`
- **Reviewed:** no

**Steps**

1. Open Kerf and start the Halden Aero order with four 10 mm holes (as in 3.1, steps 1-4).
   - Expected: "Cash" shows "$577"
2. Wait five seconds, then reload the page.

**Expected**

- "Cash" still shows "$577", Line 1 is still making the Halden Aero order, and the board no
  longer offers it

### 1.3 After ten minutes away the shop has finished the order and says so

- **Source:** KAI's decision, 20 Dec 2026, from the idea "progress while the game is closed".
  The shop runs at normal speed for the time away, two hours at most, with the same rules as
  play. Less than 30 seconds away changes nothing (1.2)
- **Starting state:** a new shop, Line 1 making the Halden Aero order (as in 3.1, steps 1-3)
- **Writes data:** No
- **Automated:** `opening.spec.ts` (the spec moves the saved time back ten minutes, then
  reloads)
- **Reviewed:** no

**Steps**

1. Close Kerf, and open it again ten minutes later.
   - Expected: a dialog titled "While you were away" says "The shop kept working for
     10 minutes."
   - Expected: it lists "Orders delivered" "1", "Cash" "+$207" and "Reputation" "+1"
2. Click "Carry on".

**Expected**

- The dialog closes, "Cash" shows "$783", and the label over Line 1 says "Idle: pick an order"
- No message about the payment drops in: the dialog has already said it

**What time away never takes** (KAI's decision, 20 Dec 2026; proved in
`src/game/state.test.ts`)

- An order on the board that the player has drawn cuts for (its card says "Draft") stays on
  the board through the time away, with its cuts, and for at least a minute after the
  return. Before, a player who drew a part and closed Kerf over lunch found order and cuts
  gone. Orders without cuts still come and go
- The foreman never starts an order that carries a draft: the player was changing it

**Other words the dialog can show** (the figures behind them are proved in
`src/game/state.test.ts`)

- After more than two hours away: "The shop kept working for 2 hours, the longest it runs
  alone."
- "Delivered late" with a count, in red, when an order was delivered after it was due
- "Level reached" with the new level, when the time away brought one
- "Cash" and "Reputation" in red with a minus sign when they fell

### 1.5 After time away with nothing in production, one line says the board has changed

- **Source:** KAI's decision, 20 Dec 2026: with no delivery there is nothing for the dialog
  of 1.3 to report, yet the orders on the board are not the ones the player left
- **Starting state:** a new shop with the tour skipped and no order started
- **Writes data:** No
- **Automated:** `opening.spec.ts` (the spec moves the saved time back ten minutes, then
  reloads)
- **Reviewed:** no

**Steps**

1. Close Kerf, and open it again ten minutes later.

**Expected**

- A message says "While you were away" and "New orders came in: the board has changed"
- There is no "While you were away" dialog, and "Cash" still shows "$600"

### 1.6 A tab hidden for ten minutes is worked through when it shows again

- **Source:** KAI's decision, 20 Dec 2026: a hidden tab draws nothing, so the shop stood
  still while the player was in another tab. Now it works through that time as in 1.3, unless
  the shop was paused
- **Starting state:** a new shop, Line 1 making the Halden Aero order (as in 3.1, steps 1-3)
- **Writes data:** No
- **Automated:** `opening.spec.ts` (the spec tells the page it is hidden, moves the clock on
  ten minutes, then tells it it is shown again)
- **Reviewed:** no

**Steps**

1. Switch to another tab, and come back ten minutes later.
   - Expected: the dialog "While you were away" lists "Orders delivered" "1" and "Cash"
     "+$207"
2. Click "Carry on".

**Expected**

- "Cash" shows "$783" and the label over Line 1 says "Idle: pick an order"

### 1.7 With the bench open, Escape closes the "While you were away" dialog and not the bench

- **Source:** KAI's decision, 20 Dec 2026, after a second read of the code: the bench's keys
  still worked behind the dialog, so one press of Escape closed both and the tool keys changed
  the design unseen
- **Starting state:** a new shop, Line 1 making the Halden Aero order (as in 3.1, steps 1-3),
  and a repeat order from Halden Aero (as in 3.2) open on the bench
- **Writes data:** No
- **Automated:** `opening.spec.ts` (hidden and shown again as in 1.6)
- **Reviewed:** no

**Steps**

1. Switch to another tab, and come back ten minutes later.
   - Expected: the dialog "While you were away" shows over the bench
2. Press Escape.

**Expected**

- The dialog closes and the bench is still open on the repeat order, its four holes in place
  ("Weight" shows "66.1 g")

### 1.4 If the factory cannot be built, Kerf says why and offers to reload

- **Source:** KAI's decision, 20 Dec 2026: when Sculta or the 3D graphics failed to start, the
  opening title stayed on "Sculta is building the factory" for ever
- **Starting state:** a browser that cannot load Sculta (the spec blocks the engine's file)
- **Writes data:** No
- **Automated:** `opening.spec.ts`
- **Reviewed:** no

**Steps**

1. Open Kerf.

**Expected**

- In place of the progress line: the heading "Kerf could not start", the text "Sculta, the
  engine that cuts every part, did not load. Check the connection, then reload." and the
  button "Reload"
- Under the button, in small type, the error as the browser gave it (for a report)

**The two other causes, not automated** (a test browser always has 3D graphics)

- No 3D graphics: "This browser could not start 3D graphics (WebGL). Turn on hardware
  acceleration in the browser’s settings, or open Kerf in another browser."
- Anything else: "Something failed while the factory was being built. Reload to try again."

## 2. The design bench

- **Related to:** Designing a part

### 2.1 Drilling under the weight limit lets the order start

- **Source:** design decision, delegated by Darren 19 Dec 2026
- **Starting state:** a new shop
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Click the Halden Aero order.
   - Expected: the bench opens with the plate, "Weight" shows "71.1 g" and the weight note
     says "3.1 g over: cut more"
   - Expected: "Make 8 on Line 1" is disabled, with the reason "Over the weight limit"
2. With "Drill 10 mm" chosen, click the plate at 17 mm left of centre, the centre, 17 mm right
   of centre, and 14 mm above centre.
   - Expected: after each click Sculta cuts the hole and the weight drops
3. Read the gauges.
   - Expected: "Weight" shows "66.1 g" and the note says "1.9 g under: +$1.72 a part"
   - Expected: "Thinnest wall" shows "4.0 mm" (the wall between the centre hole and the hole
     above it)
   - Expected: "Profit" shows "$183"

**Expected**

- "Make 8 on Line 1" is enabled

### 2.2 A cut inside a bolt hole's dashed ring is refused

- **Source:** design decision, delegated by Darren 19 Dec 2026
- **Starting state:** a new shop, the Halden Aero order open on the bench
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. With "Drill 10 mm" chosen, click the plate 30 mm left of centre and 16 mm below it (inside
   the dashed ring of the bottom-left bolt hole).

**Expected**

- The hint says "Keep clear of the dashed rings: the client’s bolts need them"
- No hole is cut: "Weight" still shows "71.1 g" and "Undo" stays disabled

### 2.3 Two holes too close together leave a wall that is too thin

- **Source:** design decision, delegated by Darren 19 Dec 2026
- **Starting state:** a new shop, the Halden Aero order open on the bench
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. With "Drill 10 mm" chosen, click the plate 6 mm left of centre, then 6 mm right of centre.
   - Expected: after the first hole "Weight" shows "69.9 g"

**Expected**

- "Thinnest wall" shows "2.0 mm" and its note says "Under 3 mm: too thin"
- "Make 8 on Line 1" is disabled, with the reason "A wall is thinner than the minimum"

### 2.4 Mirroring drills both sides at once, and Undo takes the pair back

- **Source:** design decision, delegated by Darren 19 Dec 2026
- **Starting state:** a new shop, the Halden Aero order open on the bench
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Click "Mirror left to right", then with "Drill 10 mm" click the plate 17 mm left of centre.
   - Expected: two holes are cut, 17 mm either side of centre, and "Weight" shows "68.6 g"
2. Click "Undo".

**Expected**

- Both holes are gone and "Weight" shows "71.1 g"

### 2.5 Pockets wait for a mill

- **Source:** design decision, delegated by Darren 19 Dec 2026
- **Starting state:** a new shop (no line has a mill)
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. On the bench, click "Pocket".

**Expected**

- The hint says "Needs a mill on a line", and "Drill 10 mm" stays the chosen tool

### 2.6 Opening the bench starts with the 10 mm drill and mirroring off

- **Source:** KAI's proposal, 20 Dec 2026 (mirroring left on from an earlier order doubled every
  cut on the next one without the player asking)
- **Starting state:** a new shop, the Halden Aero order open on the bench
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Click "Mirror left to right", then "Drill 6 mm".
   - Expected: both are shown as chosen
2. Click "Close the bench", then click the Halden Aero order again.

**Expected**

- "Drill 10 mm" is the chosen tool, and "Mirror left to right" and "Mirror top to bottom" are
  off
- The two buttons can be told apart by their words as well as their signs: "Mirror ↔" and
  "Mirror ↕" (both read "Mirror" until 20 Dec 2026)

### 2.7 Undo takes a cut back and Redo puts it back

- **Source:** KAI's decision, 20 Dec 2026: the bench had Undo without Redo, which drawing
  programs pair. Keys: Ctrl+Z undoes; Ctrl+Shift+Z and Ctrl+Y redo
- **Starting state:** a new shop, the Halden Aero order open on the bench
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Look at the editing tools, bottom left.
   - Expected: "Undo" and "Redo" are both disabled
2. With "Drill 10 mm" chosen, click the centre of the plate.
   - Expected: "Weight" shows "69.9 g", "Undo" is enabled and "Redo" is disabled
3. Click "Undo".
   - Expected: "Weight" shows "71.1 g" and "Redo" is enabled
4. Click "Redo".
   - Expected: "Weight" shows "69.9 g" and "Redo" is disabled
5. Click "Undo", then click the plate 17 mm left of centre.

**Expected**

- "Weight" shows "69.9 g" and "Redo" is disabled: a new cut ends what could be redone

### 2.8 An order open on the bench does not leave the board

- **Source:** KAI's decision, 20 Dec 2026: an order whose time on the board ran out while it
  was open on the bench was taken away with its cuts, and "Make" answered "Could not start:
  missing". Now the board keeps it while the bench is open, and for one minute after
- **Starting state:** a new shop, the Halden Aero order open on the bench with four holes
  drilled (as in 2.1); the spec then sets that order to leave the board in two seconds
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Wait five seconds on the bench.
2. Click "Make 8 on Line 1".

**Expected**

- The bench closes and the label over Line 1 shows "0/8": the order was still there to start

### 2.10 The part can be drilled and erased with the keyboard alone

- **Source:** design decision, delegated by Darren 19 Dec 2026 (the keys were built then; this
  scenario was written on 20 Dec 2026, when "Settings" began to list them)
- **Starting state:** a new shop, the Halden Aero order open on the bench
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Move the focus to the part (it is named "The part: arrow keys aim, Enter cuts, Delete
   erases") and press Enter.
   - Expected: a 10 mm hole is drilled at the centre: "Weight" shows "69.9 g"
2. Press Shift+Left three times and Left twice (17 mm to the left), then Enter.
   - Expected: a second hole: "Weight" shows "68.6 g"
3. Press Delete.

**Expected**

- The hole under the aim is erased: "Weight" shows "69.9 g" again

### 2.11 The bench takes the keyboard while it is open, and gives it back to the order's card

- **Source:** KAI's decision, 20 Dec 2026: with the bench open, Tab still walked through the
  buttons of the floor hidden behind it, and closing the bench left the focus nowhere
- **Starting state:** a new shop
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Move the focus to the Halden Aero order's card and press Enter.
   - Expected: the bench opens and has the focus; the floor behind it is switched off for the
     keyboard and for screen readers
2. Press Escape.

**Expected**

- The bench closes and the focus is back on the Halden Aero order's card

### 2.9 The first time a line has a mill, the bench points at "Pocket"

- **Source:** KAI's decision, 20 Dec 2026: the tour ends before the mill, and nothing said
  that a pocket is dragged, not clicked. The tip shows once; it does not show while the tour
  runs
- **Starting state:** a new shop with the tour skipped and a mill on Line 1 (the spec adds
  the mill through the game's test handle)
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Click the Halden Aero order.
   - Expected: a note titled "New tool: Pocket" says "Your line has a mill. Choose “Pocket”
     and drag across the part: a pocket takes off far more than a hole, and takes the mill
     longer.", with the button "Got it". It sits clear of the part (top left on a laptop, in
     the side panel on a phone), and the "Pocket" tool is ringed
   - Expected: the part can be drilled anywhere while the note shows: click its centre and
     "Weight" shows "69.9 g"
2. Click "Got it".
   - Expected: the note and the ring are gone
3. Close the bench and open the order again.

**Expected**

- The note does not come back

### 2.12 A hole is caught by the line through the client's bolt holes, and a guide shows it

- **Source:** Darren, 20 Dec 2026 ("people would like to cut it with perfect alignment,
  balanced across the holes they put, with the existing holes where the client's bolts go:
  could we add alignment?"); how it works is KAI's proposal. A guide is a thin green line
  across the part (green, and not dashed, so it is not taken for a dashed keep-out ring).
  Under a mouse or a finger the aim is caught by a guide within 5 pixels (7 under a finger;
  between 0.6 and 1.2 mm, and 0.8 and 1.6 mm), unless the pointer is five times nearer to a
  whole millimetre than to the guide. The spot just beside a guide can therefore only be had
  with the guides off (2.18). Where the aim is held by one guide and another crosses it within the same distance,
  the aim takes the crossing. Guides run through: the centre of the part, each bolt hole, the
  three cuts nearest the pointer, and halfway between neighbouring bolt holes. Only the
  nearest cuts count: with every cut a guide, a part full of holes caught the aim nearly
  everywhere
- **Starting state:** a new shop, the Halden Aero order open on the bench (its bolt holes sit
  34 mm either side of centre and 19 mm above and below)
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Move the pointer over the plate 17.4 mm left of centre and 18.4 mm above it.
   - Expected: one guide shows, through the two upper bolt holes
2. Click there.
   - Expected: the hole is cut 17 mm left of centre and exactly 19 mm above it, level with
     the bolt holes, and "Weight" shows "69.9 g"
3. Move the pointer 16.2 mm right of centre and 18.6 mm above it, and click.
   - Expected: the second hole is cut 16 mm right and 19 mm above: level with the first
4. Move the pointer 0.3 mm right of centre and 0.5 mm below it.

**Expected**

- Two guides show, crossing at the centre of the plate
- Away from the guides nothing changed: a click 5.3 mm right and 7.4 mm above centre cuts at
  5 mm and 7 mm, and no guide shows. After that click, with the pointer left where it is, no
  outline appears at the centre of the plate (the click puts the keyboard's focus on the part)
- Almost on a whole millimetre, well off the guide, the whole millimetre has it: a click 5.1
  mm left and 18.1 mm above centre cuts at 5 mm and 18 mm
- With the arrow keys, which step whole millimetres: a guide that lies exactly on a half
  millimetre (a bolt hole 33.5 mm from the centre, for one) is a stop of its own between the
  two whole millimetres either side, so it can be reached and no press is lost

### 2.18 Guide lines can be switched off, and Alt aims without them

- **Source:** KAI's decision, 20 Dec 2026, from how drawing and CAD programs handle it (a
  held key or a switch; searched the same day). A guide holds the aim within its reach, so
  the spot just beside a guide can only be had with the guides off: the switch (on a phone
  too) and, with a keyboard, G or Alt held. The switch stays as set while Kerf is open
- **Starting state:** a new shop, the Halden Aero order open on the bench, on a laptop
- **Writes data:** No
- **Automated:** `bench.spec.ts` (laptop size only: Alt and G need a keyboard; the switch
  under a finger is checked in 2.19)
- **Reviewed:** no

**Steps**

1. Look at the editing tools.
   - Expected: "Guide lines" (its name on the button is "Guides") is pressed
2. Click "Guide lines", then move the pointer 17.4 mm left of centre and 18.3 mm above it.
   - Expected: the button is no longer pressed and no guide shows
3. Click there.
   - Expected: the hole is cut on whole millimetres: 17 mm left and 18 mm above centre
4. Press G, then hold Alt and click 16.2 mm right of centre and 18.6 mm above it.

**Expected**

- "Guide lines" is pressed again (G switches it), and the hole made with Alt held is cut at
  16 mm right and 19 mm above centre by whole millimetres alone: no guide showed
- Alt and G act at once, without moving the pointer: a guide that shows goes when Alt is
  pressed and comes back when it is let go. The same for an aim made with the arrow keys and G
- Closing the bench and opening another order keeps the switch as it was set

### 2.13 On a round part the guides find the spot halfway between two bolts

- **Source:** Darren, 20 Dec 2026 (as 2.12; his screenshot was a flange with six bolts, where
  mirroring cannot give an even result); how it works is KAI's proposal. Only a part whose
  bolts sit evenly on one circle gets these guides: the bolt circle itself, a line from the
  centre through each bolt, and a line halfway between each pair of neighbours. A cut already
  made adds its own circle and line (the three nearest the pointer). The lines from the
  centre start 8 mm out: nearer in they lie closer together than the catch
- **Starting state:** a new shop with the tour skipped, and an order for a flange open on the
  bench: 88 mm across, an 18 mm bore, six 6 mm bolts on a 72 mm circle, the first at 30
  degrees, to weigh 86 g or less (the spec puts the order on the board through the game's test handle)
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Choose "Drill 6 mm" and move the pointer 18.3 mm right of centre and 30.9 mm above it.
   - Expected: two guides show: the bolt circle, and a line from the centre that passes
     halfway between two bolts
2. Click there.

**Expected**

- The hole is cut on the bolt circle, 36 mm from the centre, at 60 degrees: exactly halfway
  between the bolts at 30 and 90 degrees
- A pocket placed with one click (no drag) lands where its outline showed: clicked 12.3 mm
  right and 20.5 mm above centre it sits on the same line from the centre, 24 mm out

### 2.14 "Repeat" drills one hole as an even ring around the centre

- **Source:** Darren, 20 Dec 2026 (as 2.12; he chose guide lines and repeating around the
  centre, both); the words are KAI's proposal. The count starts at the number of bolts on the
  part's bolt circle, or at 2 on a part without one, and goes from 2 to 12. It works together
  with both "Mirror" buttons. Key: R
- **Starting state:** as 2.13
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Click "Repeat around the centre" (its name on the button is "Repeat").
   - Expected: the button is pressed and a count beside it shows "×6", with the buttons
     "Fewer copies" and "More copies"
2. With "Drill 10 mm", click the part 20 mm right of centre.
   - Expected: six holes are cut, 20 mm from the centre and 60 degrees apart, and "Weight"
     shows "84.0 g" (it was "91.5 g")
3. Click "Undo".
   - Expected: all six holes are gone in one step: "Weight" shows "91.5 g"
4. Click "Fewer copies" twice, then click the part 20 mm right of centre.
   - Expected: the count shows "×4" and four holes are cut, 90 degrees apart
   - Expected: before the click, the outline under the pointer shows every copy: in ink
     where it will be cut, in red where it would touch a dashed ring or miss the part
5. Choose "Erase" and click one of the four holes.
   - Expected: all four are erased together: while "Repeat" (or a "Mirror") is on, erasing
     takes a cut's copies with it. The outline under the pointer shows all four before the click
6. Click "Undo", so the four holes are back, then click "Repeat around the centre" again.

**Expected**

- The button is no longer pressed and the count is gone: the next click drills one hole, and
  "Erase" takes one hole at a time again
- Opening another order starts with "Repeat" off, as with "Mirror"

**Other words the bench can show while "Repeat" is on**

- With "Pocket" chosen and a count other than 2 or 4: "A pocket repeats 2 or 4 times: this
  one is cut once"
- With an isogrid tool chosen and a count other than 2, 3 or 6: "A triangle repeats 2, 3 or
  6 times: this one is cut once"
- "Fewer copies" is disabled at "×2" and "More copies" at "×12"
- When some copies cannot be cut, the others are, and the hint says for example "4 of 6
  copies cut: the others would touch a dashed ring or miss the part". "Undo" takes the cut
  and the sentence away

### 2.15 The bench says why the client wants the part lighter, and where cuts may go

- **Source:** Darren, 20 Dec 2026, after playing ("What is the goal of putting holes? I just
  know that more holes = more money but take longer. Can I simply put random holes into
  clients' metal?"); the words are KAI's proposal. Every client has one sentence of its own
  (the list is in `src/game/orders.ts`, `clients`)
- **Starting state:** a new shop with the tour skipped
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Click the Halden Aero order.

**Expected**

- Under the order's figures the bench shows, as the client's words, "It flies: every gram
  left in the part is fuel burnt."
- After it: "Cut where you like, but keep off the dashed rings and leave no wall thinner
  than 3 mm." (the figure is the order's minimum wall)
- On a laptop the two sentences stay. On a phone they show until the first cut is made, and
  not while the tour runs: the gauges need the room

### 2.16 The hint line says what the last cut earned and what it cost in time

- **Source:** Darren, 20 Dec 2026, after playing ("I just know that more holes = more money
  but take longer? but how does it work?"); the words are KAI's proposal. The figures are the
  bench's own: money a part (pay, bonus and chips sold) and seconds a part on the chosen line
- **Starting state:** a new shop, the Halden Aero order open on the bench
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. With "Drill 10 mm", click the plate 17 mm left of centre.
   - Expected: the hint line above the part says "1.9 g still to lose"
2. Click the plate at the centre, then 17 mm right of centre.
   - Expected: "Weight" shows "67.3 g" and the hint says "Every gram under the limit earns a
     bonus. More cuts take longer": the cut that brought the part under the limit
3. Click the plate 14 mm above centre.
   - Expected: "Weight" shows "66.1 g" and the hint says "Last cut: +$1.15 and +0.6 s a part"
4. Click "Undo".

**Expected**

- The hint says "Taken back: −$1.15 and −0.6 s a part"

**Other words the hint line can show**

- Before the first cut: "Tap the part to drill. Get it under 68 g" (the order's limit); with
  "Pocket" chosen "Drag on the part to mill a pocket"; with "Slot" chosen "Drag on the part to
  cut a slot"
- With "Erase" chosen: "Tap a cut to remove it"
- A cut that splits the part: "A cut splits the part: undo it or erase it"
- A wall too thin: "The red line marks a wall that is too thin", or for cuts that overlap
  "Overlapping cuts leave a thin sliver: move or erase one"
- A locked tool: what unlocks it, for example "Buy the 16 mm drill in the shop"
- A cut the engine refuses: "Sculta could not cut that there. Try a spot a millimetre away"

### 2.19 A finger shows where the cut will land before it cuts

- **Source:** KAI's decision, 20 Dec 2026: a tap cut at once, so on a phone no guide was
  ever seen, and a finger hides the spot it presses. Under a finger a guide catches from further off: 7
  pixels, between 0.8 and 1.6 mm
- **Starting state:** a new shop, the Halden Aero order open on the bench, on a touch screen
- **Writes data:** No
- **Automated:** `bench.spec.ts` (phone size only)
- **Reviewed:** no

**Steps**

1. Press a finger on the plate 10 mm left of centre and 12 mm above it, and keep it down.
   - Expected: the drill's outline shows under the finger and nothing is cut yet
2. Slide the finger to 17 mm left of centre and 18.6 mm above it.
   - Expected: the outline follows, and the guide through the upper bolt holes shows
3. Lift the finger.

**Expected**

- The hole is cut where the finger lifted: 17 mm left and 19 mm above centre
- A finger that slides off the part and lifts there cuts nothing, without a refusal
- A second finger arriving turns the view and cuts nothing, as before
- With "Erase" chosen, a finger that slides across a cut leaves it: erasing wants a tap
- With "Guide lines" switched off, a tap 10.2 mm right and 18.4 mm above centre cuts at 10 mm
  and 18 mm (with them on it would be caught by the bolt holes' line, 19 mm above)
- On a phone the cutting tools are wider than the screen and scroll sideways: their far edge
  fades while there is more, and "Move" and "Erase" come before the mill tools, so they are
  in view from the first order on

### 2.17 The first round part points at "Repeat"

- **Source:** KAI's decision, 20 Dec 2026: "Repeat" is one more button among six, and a round
  part is where it matters. The note shows once, not while the tour runs, and after the note
  about "Pocket" if both are due
- **Starting state:** as 2.13 (a new shop with the tour skipped, a flange order on the board)
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. Open the flange order.
   - Expected: a note titled "Round part: try “Repeat”" says "Choose “Repeat” and drill one
     hole: the bench copies it evenly around the centre, once for each of the client’s
     bolts.", with the button "Got it". The "Repeat" button is ringed
2. Click "Repeat around the centre".

**Expected**

- The note and the ring are gone, and they do not come back when the order is opened again
- "Got it" does the same without turning "Repeat" on
- On a phone, where the note sits in the side panel, the client's name is back in view once
  the note is gone

### 2.20 "Move" picks a cut up and puts it down somewhere else

- **Source:** KAI's decision, 20 Dec 2026, following Darren's wish for cuts that line up: a
  hole a millimetre out of line could only be erased and drilled again. The guides work
  while a cut is moved (the cut itself gives none). Key: D
- **Starting state:** a new shop, the Halden Aero order open on the bench
- **Writes data:** No
- **Automated:** `bench.spec.ts`
- **Reviewed:** no

**Steps**

1. With "Drill 10 mm", click the plate 17 mm left of centre and 5 mm above it.
   - Expected: "Weight" shows "69.9 g"
2. Choose "Move".
   - Expected: the hint says "Drag a cut to move it"
3. Press on the hole, drag to 16.6 mm left of centre and 0.4 mm above it, and let go.
   - Expected: while dragging, the hole's outline follows the pointer and, near the centre
     line, a guide shows
   - Expected: the hole now sits 17 mm left of centre, on the centre line; "Weight" still
     shows "69.9 g"
4. Press on the hole, drag it onto the dashed ring of the upper left bolt hole (34 mm left,
   19 mm above centre), and let go.
   - Expected: the hint says "Keep clear of the dashed rings: the client’s bolts need them"
     and the hole stays where it was
5. Click "Undo".

**Expected**

- The hole is back where it was first drilled, 5 mm above the centre line: a move is one step
  for "Undo"
- With the keyboard: the focus on the part, "Move" chosen, Enter picks up the cut under the
  aim (the hint says "Arrow keys move it, Enter puts it down"), the arrow keys move it and
  Enter puts it down
- While a "Mirror" or "Repeat" is on, the copies the cut would have been made with move with
  it; copies that cannot be put down are left out and the hint says how many, as when cutting

## 3. Production and payment

- **Related to:** Making an order

### 3.1 The line makes, packs and ships the order, and the client pays

- **Source:** design decision, delegated by Darren 19 Dec 2026
- **Starting state:** a new shop
- **Writes data:** No
- **Automated:** `production.spec.ts`
- **Reviewed:** no

**Steps**

1. Click the Halden Aero order.
2. With "Drill 10 mm", click the plate 17 mm left of centre, the centre, 17 mm right of
   centre, and 14 mm above centre.
3. Click "Make 8 on Line 1".
   - Expected: the bench closes, "Cash" shows "$577" ($23 of aluminium bought), and the label
     over Line 1 shows "0/8"
4. Click "Four times speed" and wait.
   - Expected: the label over Line 1 counts up to "8/8", then shows "Shipping"

**Expected**

- A message says "Halden Aero paid $207" and "On time. +1 reputation"
- "Cash" shows "$783", and the label over Line 1 says "Idle: pick an order"

### 3.2 A repeat order is made again with one click

- **Source:** KAI's decision, 20 Dec 2026, from the idea "a one-tap make again on repeat
  orders". A repeat order keeps the cuts and the weight it was made with, so it can start
  without the bench. Clicking the card itself still opens the bench, to change the cuts
- **Starting state:** a new shop with the tour skipped, and two repeat orders from Halden Aero
  on the board, each for 12 plates with the four holes of 3.1 (the spec puts them on the
  board through the game's test handle)
- **Writes data:** No
- **Automated:** `production.spec.ts`
- **Reviewed:** no

**Steps**

1. Look at the two repeat orders on the board.
   - Expected: each card carries the repeat sign (two arrows in a circle, named "Repeat
     order"), and under each is the button "Make again on Line 1"
2. Click "Make again on Line 1" under the first of them.
   - Expected: a message says "Line 1 is cutting" and "Halden Aero: 12 plates, as last time"
   - Expected: that order leaves the board, "Cash" shows "$565" ($35 of aluminium bought),
     and the label over Line 1 shows "0/12"

**Expected**

- Under the other repeat order the button now reads "Every line is busy" and is disabled

**Other words the button can show** (rules proved in `src/game/state.test.ts`)

- "Needs a mill on a line", disabled: the order's cuts need a mill and no line has one
- "Stock costs $35", disabled: the shop has less cash than the order's metal costs
- "Late on Line 1: paid 60%", enabled and in red: the fastest idle line cannot finish before
  the order is due. The player may still start it. Rule: the button picks the idle line that
  finishes soonest, by the same reckoning the bench shows ("All 12 ready in ...")
- "Open it on the bench", disabled: the order has lost the cuts it was made with (not expected)
- If the shop changed in the instant of the click: a message "Not started" with the button's
  new words

**Repeat orders and time** (KAI's decision, 20 Dec 2026)

- A repeat order asks for four more parts than the order before it, and is given
  proportionally more time: before, a chain of repeats kept the first order's time and ended
  up late

### 3.4 A repeat order that would be late says so on its button

- **Source:** KAI's decision, 20 Dec 2026: "Make again" started the order without the
  warning the bench gives ("after the 5:00 due: paid 60%"), and a late order costs reputation
- **Starting state:** a new shop with the tour skipped, and one repeat order from Halden Aero
  for 12 plates (as in 3.2) that is due 20 seconds after it starts: less than Line 1 needs
- **Writes data:** No
- **Automated:** `production.spec.ts`
- **Reviewed:** no

**Steps**

1. Look at the repeat order's button.
   - Expected: it reads "Late on Line 1: paid 60%", in red, and can be clicked
2. Click it.

**Expected**

- A message says "Line 1 is cutting", and the label over Line 1 shows "0/12"

### 3.3 The foreman starts a repeat order on an idle line, and says so

- **Source:** KAI's decision, 20 Dec 2026, from the idea "the foreman's work shown on the
  floor": a line that starts by itself needs a word. On the floor, the foreman's desk stands
  in front of Line 1 once hired, and its lamp is green while a job the foreman started runs
  (judged by eye, `e2e/look`)
- **Starting state:** a new shop with the tour skipped and a foreman hired (the spec hires
  the foreman through the game's test handle)
- **Writes data:** No
- **Automated:** `production.spec.ts`
- **Reviewed:** no

**Steps**

1. A repeat order from Halden Aero, for 12 plates, arrives on the board (the spec puts it
   there, as in 3.2).

**Expected**

- A message says "The foreman started Line 1" and "Halden Aero: 12 plates, as last time"
- The order leaves the board and the label over Line 1 shows "0/12"

**What the foreman leaves alone** (rule proved in `src/game/state.test.ts`)

- A repeat order that no idle line can finish before it is due: the foreman never starts an
  order that would be late. It stays on the board for the player, whose button says "Late on
  Line 1: paid 60%"
- The order that is open on the bench: the player is changing its cuts, and would find it
  gone. The foreman may start it once the bench is closed

## 4. The shop

- **Related to:** Growing the shop

### 4.1 Upgrades above the shop's level are locked

- **Source:** design decision, delegated by Darren 19 Dec 2026
- **Starting state:** a new shop (level 1, $600)
- **Writes data:** No
- **Automated:** `shop.spec.ts`
- **Reviewed:** no

**Steps**

1. Click "Shop".

**Expected**

- "Add a mill" on Line 1 shows "Level 2" and is disabled
- "Line 2" shows "Level 2" and is disabled
- "16 mm drill" shows "$450" and can be bought

### 4.2 Buying the 16 mm drill takes the money and unlocks the tool

- **Source:** design decision, delegated by Darren 19 Dec 2026
- **Starting state:** a new shop (level 1, $600)
- **Writes data:** No
- **Automated:** `shop.spec.ts`
- **Reviewed:** no

**Steps**

1. Click "Shop", then the "16 mm drill" button showing "$450".
   - Expected: a message says "16 mm drill" and "Bought", and "Cash" shows "$150"
2. Close the shop and click the Halden Aero order.

**Expected**

- On the bench, "Drill 16 mm" can be chosen

### 4.3 A dot on "Shop" says something new can be bought

- **Source:** KAI's decision, 20 Dec 2026: nothing told the player that a payment had put a
  new machine within reach. The dot stays away during the tour, which points at the shop
  itself at step 8
- **Starting state:** a new shop (level 1, $600: the 16 mm drill at $450 can be bought), the
  tour running
- **Writes data:** No
- **Automated:** `shop.spec.ts`
- **Reviewed:** no

**Steps**

1. Look at "Shop" while the tour card shows.
   - Expected: no dot
2. Click "Skip tour".
   - Expected: an orange dot shows on the corner of "Shop", described to screen readers as
     "Something new can be bought"
3. Click "Shop", then "Close the shop".

**Expected**

- The dot is gone, and stays gone until something else comes within reach

### 4.4 Escape closes the shop

- **Source:** KAI's decision, 20 Dec 2026: "Settings" and the bench already close with Escape
- **Starting state:** a new shop
- **Writes data:** No
- **Automated:** `shop.spec.ts`
- **Reviewed:** no

**Steps**

1. Click "Shop", then press Escape.

**Expected**

- The shop panel closes

## 5. The guided tour

- **Related to:** First visit

The tour has eight steps. Each card shows "Step n of 8", a title, a line or two of text and
"Skip tour". It rings one thing on screen and never stops the player clicking anything else.
Steps 2, 3, 4, 6 and 8 move on when the player does what they ask; steps 1, 5 and 7 have a
button. Step 6 points at the "Make" button only while it can be clicked: until then the tour
stays on step 5 and says what to fix (5.8). Where the player is decides the step, not a counter, so going back (closing the bench,
undoing every cut) takes the tour back too.

### 5.1 A first visit is walked from the welcome to the bench

- **Source:** Darren, 19 Dec 2026 ("a guided tour for beginners, like the usual in-game
  walkthrough"); the words are KAI's proposal
- **Starting state:** a browser that has never opened Kerf
- **Writes data:** No
- **Automated:** `tour.spec.ts`
- **Reviewed:** yes (Darren, 20 Dec 2026)

**Steps**

1. Open Kerf and wait for the factory.
   - Expected: a card shows "Step 1 of 8", "Welcome to Kerf" and "Clients send a metal blank
     and a weight limit. You drill it lighter, your line makes every copy, and the client pays.
     This tour takes you through your first order."
   - Expected: the card has the buttons "Start the tour" and "Skip tour"
2. Click "Start the tour".
   - Expected: the card shows "Step 2 of 8", "Open your first order" and "Halden Aero wants 8
     plates, each under 68 g. Click the order to put a plate on the bench."
   - Expected: the Halden Aero order is ringed
3. Click the Halden Aero order.

**Expected**

- The bench opens and the card shows "Step 3 of 8", "Drill the plate" and "The plate weighs
  71.1 g, 3.1 g too heavy. Click the plate to drill a 10 mm hole. Keep clear of the dashed
  rings: the client’s bolts go there."

### 5.2 On the bench the tour follows the cuts to the Make button

- **Source:** Darren, 19 Dec 2026; the words are KAI's proposal
- **Starting state:** a new shop, the tour at step 3 (as in 5.1)
- **Writes data:** No
- **Automated:** `tour.spec.ts`
- **Reviewed:** yes (Darren, 20 Dec 2026)

**Steps**

1. With "Drill 10 mm" chosen, click the plate 17 mm left of centre.
   - Expected: the card shows "Step 4 of 8", "Get under the limit" and "Sculta cut the hole and
     weighed the part. Keep drilling until the weight is under 68 g.", and the weight gauge is
     ringed
2. Click the plate at the centre, 17 mm right of centre, and 14 mm above centre.
   - Expected: "Weight" shows "66.1 g" and the card shows "Step 5 of 8", "Keep the walls
     strong" and "Holes too close together leave a thin wall, and the client refuses it. Keep
     the thinnest wall at 3 mm or more.", with the button "Next"
3. Click "Next".

**Expected**

- The card shows "Step 6 of 8", "Send it to the line" and "Click “Make 8 on Line 1”. The shop
  buys the aluminium and Line 1 starts cutting.", and the button "Make 8 on Line 1" is ringed

### 5.3 The tour waits for the line, then ends at the Shop when the client pays

- **Source:** Darren, 19 Dec 2026; the words are KAI's proposal
- **Starting state:** a new shop, the tour at step 6 (as in 5.2)
- **Writes data:** No
- **Automated:** `tour.spec.ts`
- **Reviewed:** yes (Darren, 20 Dec 2026)

**Steps**

1. Click "Make 8 on Line 1".
   - Expected: the bench closes and the card shows "Step 7 of 8", "Watch your line" and "Line 1
     saws, drills, checks and packs each plate, then a truck delivers them. To wait less, click
     “Four times speed”.", with the button "Got it"
2. Click "Got it", then "Four times speed", and wait.
   - Expected: the card is gone while the line works
   - Expected: when "Halden Aero paid $207" appears, the card comes back with "Step 8 of 8",
     "Paid: now grow the shop" and "Spend your cash in the Shop on bigger drills, faster
     machines and more lines. Deliver on time to reach the next level.", and "Shop" is ringed
3. Click "Shop".

**Expected**

- The shop opens and the tour card is gone
- After a reload the tour does not come back

### 5.4 Skipping the tour ends it for good and leaves the tip on the first order

- **Source:** Darren, 19 Dec 2026; KAI's proposal
- **Starting state:** a browser that has never opened Kerf
- **Writes data:** No
- **Automated:** `tour.spec.ts`
- **Reviewed:** yes (Darren, 20 Dec 2026)

**Steps**

1. Open Kerf and wait for the factory.
   - Expected: the card shows "Welcome to Kerf"
2. Press Tab until "Skip tour" has the focus, and press Enter.
   - Expected: the card is gone, and the board's heading shows the tip "Start here: open this
     order"
3. Reload the page.

**Expected**

- The tour does not come back, and the tip still shows

### 5.5 Closing the bench takes the tour back to the order

- **Source:** KAI's proposal
- **Starting state:** a new shop, the tour at step 3 (as in 5.1)
- **Writes data:** No
- **Automated:** `tour.spec.ts`
- **Reviewed:** yes (Darren, 20 Dec 2026)

**Steps**

1. Click "Close the bench".

**Expected**

- The card shows "Step 2 of 8" and "Open your first order" again

### 5.6 Coming back to a line at work resumes the tour there

- **Source:** KAI's proposal
- **Starting state:** a new shop, the tour at step 7 (as in 5.3, step 1)
- **Writes data:** No
- **Automated:** `tour.spec.ts`
- **Reviewed:** yes (Darren, 20 Dec 2026)

**Steps**

1. Wait five seconds, then reload the page.

**Expected**

- The card shows "Step 7 of 8" and "Watch your line"

### 5.7 "Show the tour" starts it again from the welcome

- **Source:** KAI's proposal
- **Starting state:** a new shop, the tour skipped (as in 5.4)
- **Writes data:** No
- **Automated:** `tour.spec.ts`
- **Reviewed:** no (Darren reviewed it on 20 Dec 2026 with "Show the tour" as a button of its
  own; later that day the button moved into "Settings", section 6)

**Steps**

1. Click "Settings", then "Show the tour".
   - Expected: the "Settings" panel closes

**Expected**

- The card shows "Step 1 of 8" and "Welcome to Kerf", and the tip "Start here: open this
  order" is hidden while the tour runs

### 5.8 A wall that is too thin keeps the tour on step 5 until it is fixed

- **Source:** KAI's decision, 20 Dec 2026, on the point left open on 20 Dec 2026: before, the
  tour reached step 6 and ringed "Make 8 on Line 1" while it was greyed out
- **Starting state:** a new shop, the tour at step 3 (as in 5.1)
- **Writes data:** No
- **Automated:** `tour.spec.ts`
- **Reviewed:** no

**Steps**

1. With "Drill 10 mm" chosen, click the plate 6 mm left of centre, 6 mm right of centre, and
   14 mm above centre.
   - Expected: the weight is under 68 g, "Thinnest wall" shows "2.0 mm" and "Make 8 on Line 1"
     is disabled
   - Expected: the card shows "Step 5 of 8", "Keep the walls strong" and "The red line marks a
     wall thinner than 3 mm, and the client refuses that. Choose “Erase”, click a hole next to
     the red line, then drill it further away.", with no "Next" button, and the wall gauge is
     ringed
2. Click "Erase", then click the plate 6 mm right of centre.
   - Expected: the hole is gone and the card shows "Step 4 of 8" and "Get under the limit"
3. Click "Drill 10 mm", then click the plate 17 mm right of centre.
   - Expected: the card shows "Step 5 of 8", "Keep the walls strong" and "Holes too close
     together leave a thin wall, and the client refuses it. Keep the thinnest wall at 3 mm or
     more.", with the button "Next"
4. Click "Next".

**Expected**

- The card shows "Step 6 of 8" and "Send it to the line", and "Make 8 on Line 1" is enabled

### 5.9 A part cut in two keeps the tour on step 5, with the bench's own reason

- **Source:** KAI's decision, 20 Dec 2026, with 5.8: "Make" can be greyed out for reasons
  other than a thin wall (a part cut in two, every line busy, too little cash). The tour then
  repeats the bench's own reason instead of pointing at a button that does nothing
- **Starting state:** a new shop, the tour at step 6 (as in 5.2: four holes drilled and "Next"
  clicked)
- **Writes data:** No
- **Automated:** `tour.spec.ts`
- **Reviewed:** no

**Steps**

1. With "Drill 10 mm" chosen, drill a column of holes down the middle of the plate, from its
   bottom edge to its top edge: click 7 mm above centre, then 8, 16 and 24 mm below centre,
   then 21 and 26 mm above centre.
   - Expected: "Thinnest wall" notes "The part falls apart" and "Make 8 on Line 1" is disabled
   - Expected: the card shows "Step 5 of 8", "Not ready to make yet" and "A cut splits the
     part in two. “Make 8 on Line 1” can be clicked once that is solved.", with no "Next"
     button
2. Click "Undo" twice.

**Expected**

- The card shows "Step 6 of 8" and "Send it to the line", and "Make 8 on Line 1" is enabled

## 6. Sound and settings

- **Related to:** Sound

Every sound is made in the browser when Kerf opens: there are no recordings. A browser plays
sound only after the player's first click or key press, so Kerf is silent until then. The
"Settings" button (a gear, top right) opens a panel with the switches "Sound", "Sound effects"
and "Music", the slider "Volume", a line naming the music that plays, and the buttons "Show the
tour" and "Start a new shop". The choices are kept in the browser apart from the shop, so a new
shop keeps them.

### 6.1 Sound starts with the first click, and "Settings" shows it on

- **Source:** Darren, 20 Dec 2026 ("add sound effects and bgm"); the design is KAI's
- **Starting state:** a browser that has never opened Kerf
- **Writes data:** No
- **Automated:** `sound.spec.ts`
- **Reviewed:** no

**Steps**

1. Open Kerf and wait for the factory.
   - Expected: nothing is heard yet
2. Click "Start the tour".
   - Expected: quiet music fades in
3. Click "Settings".
   - Expected: a panel titled "Settings" opens, with "Sound" on, "Sound effects" on, "Music" on
     and "Volume" at 70
   - Expected: the panel says "Playing: Morning shift, made in your browser" and "Press M to
     turn all sound off or on"

**Expected**

- The panel also holds the buttons "Show the tour" and "Start a new shop"

### 6.2 The bench answers each cut with a sound

- **Source:** Darren, 20 Dec 2026; the design is KAI's
- **Starting state:** a new shop, the Halden Aero order open on the bench
- **Writes data:** No
- **Automated:** `sound.spec.ts`
- **Reviewed:** no

**Steps**

1. With "Drill 10 mm" chosen, click the plate 17 mm left of centre.
   - Expected: a short drill sound as the hole appears
2. Click the plate 30 mm left of centre and 16 mm below it (inside a dashed ring).
   - Expected: a dull double knock, with the hint "Keep clear of the dashed rings: the client’s
     bolts need them"
3. Click the plate at the centre, then 17 mm right of centre.
   - Expected: a drill sound for each hole
   - Expected: the second of these takes the weight under the 68 g limit: a rising two-note
     chime
4. Click the plate 14 mm above centre.
   - Expected: a drill sound, "Weight" shows "66.1 g", and no second chime
5. Click "Undo".
   - Expected: a falling blip, and the last hole is gone

**Expected**

- The chime was heard once: only for the cut that took the part under the limit

### 6.3 The line is heard at work, "Pause" quiets the machines, and the payment rings

- **Source:** Darren, 20 Dec 2026; the design is KAI's
- **Starting state:** a new shop
- **Writes data:** No
- **Automated:** `sound.spec.ts`
- **Reviewed:** no

**Steps**

1. Click the Halden Aero order, drill four 10 mm holes (17 mm left of centre, the centre,
   17 mm right of centre, 14 mm above centre) and click "Make 8 on Line 1".
   - Expected: a motor starts up, then the saw is heard as it cuts each blank and the drill as
     it plunges
2. Click "Pause".
   - Expected: the machines fall silent; the music plays on
3. Click "Four times speed" and wait for the message "Halden Aero paid $207".
   - Expected: the machines are heard again while the line works
   - Expected: a cash-register ring with the message

**Expected**

- After the truck has left, the machines are silent again

### 6.4 "Sound effects" off silences the effects and keeps the music, also after a reload

- **Source:** KAI's proposal
- **Starting state:** a new shop, the tour started (so sound is on)
- **Writes data:** No
- **Automated:** `sound.spec.ts`
- **Reviewed:** no

**Steps**

1. Click "Settings", then the switch "Sound effects".
   - Expected: "Sound effects" is off, "Music" stays on and the music plays on
2. Press Escape, click the Halden Aero order and click the plate at the centre.
   - Expected: the hole is cut and "Weight" shows "69.9 g", with no drill sound
3. Reload the page and click "Settings".

**Expected**

- "Sound effects" is still off and "Music" is still on

### 6.5 "Music" off stops the music, and "Volume" is kept, also after a reload

- **Source:** KAI's proposal
- **Starting state:** a new shop, the tour started (so sound is on)
- **Writes data:** No
- **Automated:** `sound.spec.ts`
- **Reviewed:** no

**Steps**

1. Click "Settings", then the switch "Music".
   - Expected: "Music" is off, the music fades out and the panel says "Music is off"
2. Set "Volume" to 30.
3. Reload the page and click "Settings".

**Expected**

- "Music" is still off, "Volume" is at 30, and no music plays

### 6.6 The M key turns all sound off and on

- **Source:** KAI's proposal
- **Starting state:** a new shop, the tour started (so sound is on)
- **Writes data:** No
- **Automated:** `sound.spec.ts`
- **Reviewed:** no

**Steps**

1. Press M.
   - Expected: a message says "Sound off" and "Press M to turn it back on", and the music stops
2. Click "Settings".
   - Expected: "Sound" is off; "Sound effects", "Music" and "Volume" are greyed out and keep
     their values (on, on, 70); the panel says "All sound is off"
3. Press M.

**Expected**

- A message says "Sound on" and "Press M to turn it off", "Sound" is on in the panel, and the
  music plays again

### 6.7 A new shop keeps the sound choices

- **Source:** KAI's proposal
- **Starting state:** a new shop with the 16 mm drill bought ("Cash" shows "$150") and "Music"
  switched off
- **Writes data:** No
- **Automated:** `sound.spec.ts`
- **Reviewed:** no

**Steps**

1. Click "Settings", then "Start a new shop".
   - Expected: a dialog asks "Start a new shop?" and says "This shop, its machines and its
     cash are lost. Your sound choices are kept.", with the buttons "Keep this shop" (it has
     the focus) and "Start a new shop"
2. Click "Keep this shop".
   - Expected: the dialog closes and "Cash" still shows "$150"
3. Click "Start a new shop" in "Settings" again, then "Start a new shop" in the dialog.
   - Expected: "Cash" shows "$600" and the "Settings" panel closes
4. Click "Settings".

**Expected**

- "Music" is still off

### 6.8 "Settings" closes with Escape, with a click outside it, and when the shop opens

- **Source:** KAI's proposal
- **Starting state:** a new shop
- **Writes data:** No
- **Automated:** `sound.spec.ts`
- **Reviewed:** no

**Steps**

1. Click "Settings", then press Escape.
   - Expected: the panel closes and the "Settings" button has the focus
2. Click "Settings", then click the factory floor outside the panel.
   - Expected: the panel closes
3. Click "Settings", then click "Shop".

**Expected**

- The shop opens and the "Settings" panel is closed

### 6.9 Music files in the music folder play in place of the built-in music

- **Source:** Darren, 20 Dec 2026 ("If bgm needs music I can use Gemini Lyria to produce it
  later on")
- **Starting state:** a browser that has never opened Kerf; the music folder's track list names
  one file, titled "Shift change"
- **Writes data:** No
- **Automated:** `sound.spec.ts`
- **Reviewed:** no

**Steps**

1. Open Kerf, click "Start the tour" and click "Settings".

**Expected**

- The panel says "Playing: Shift change", and the built-in "Morning shift" is not heard

### 6.10 Kerf falls silent while its tab is hidden

- **Source:** KAI's proposal
- **Starting state:** a shop with music playing and a line at work
- **Writes data:** No
- **Manual only:** a test browser does not hide a tab the way a person switching tabs does
- **Reviewed:** no

**Steps**

1. Switch to another browser tab.
   - Expected: Kerf falls silent within a second
2. Switch back to Kerf.

**Expected**

- The music and the machines are heard again

### 6.11 "Settings" lists the keys

- **Source:** KAI's decision, 20 Dec 2026: the keys were only in the README and in tooltips
- **Starting state:** a new shop, on a laptop (a phone has no keys: the list is not shown there)
- **Writes data:** No
- **Automated:** `sound.spec.ts` (laptop size only)
- **Reviewed:** no

**Steps**

1. Click "Settings".
   - Expected: "Keys" shows as a closed heading
2. Move to "Keys" with the Tab key and press Space (or click it).
   - Expected: the shop is not paused: Space opens the list here

**Expected**

- The list opens: "Space" "Pause, and start again", "M" "All sound off, and on", "Esc" "Close
  the bench, the shop or a panel", and the bench keys:
  - "1 2 3 4" "On the bench: the drills"
  - "P S T Y" "Pocket, slot, isogrid up and down"
  - "E" "Erase"
  - "D" "Move a cut"
  - "X V" "Mirror left to right, top to bottom"
  - "R" "Repeat around the centre"
  - "G" "Guide lines on and off (hold Alt to aim without them)"
  - "Ctrl+Z" "Undo; with Shift, redo"
  - "Arrows" "Aim on the part (Shift: 5 mm); Enter cuts"

### 6.12 "Settings" says Kerf is free software and links to its source

- **Source:** Darren, 20 Dec 2026: go live with the source open. Kerf sends Sculta, which is
  under the GPL (version 3 or later), to every visitor, so Kerf's own code is offered under
  the same licence and the game says where to find it
- **Starting state:** a new shop
- **Writes data:** No
- **Automated:** `sound.spec.ts`
- **Reviewed:** no

**Steps**

1. Click "Settings".

**Expected**

- At the foot of the panel: "Kerf is free software under the GPL, version 3 or later, built
  on Sculta." with the link "Source code", which leads to
  https://github.com/SpliceReborn/kerf and opens in a new tab

## 7. Keys and the view

- **Related to:** Running the shop

### 7.1 Space pauses the shop and starts it again at the speed it had

- **Source:** KAI's decision, 20 Dec 2026: Space pauses a video, and players reach for it.
  On the speed button that is already chosen it pauses too (the focus rests there after a
  click). On any other button it keeps its usual meaning, so a keyboard player can still
  choose a speed with Tab and Space; the same for a switch and the volume slider. On the
  bench it does nothing
- **Starting state:** a new shop with the tour skipped
- **Writes data:** No
- **Automated:** `keys.spec.ts`
- **Reviewed:** no

**Steps**

1. Click "Four times speed", then press Space (the focus is still on that button).
   - Expected: "Pause" is the chosen speed
2. Press Space again.
   - Expected: "Four times speed" is the chosen speed again
3. Click an empty part of the floor, then press Space twice.
   - Expected: "Pause" is chosen after the first press and "Four times speed" after the second
4. Move the focus to "Double speed" (not the chosen speed) and press Space.

**Expected**

- "Double speed" is the chosen speed: there Space presses the button, as on any button

### 7.2 "Reset view" appears once the camera is moved, and puts the shop back in view

- **Source:** KAI's decision, 20 Dec 2026: after dragging or zooming there was no way back to
  the opening view short of reloading
- **Starting state:** a new shop with the tour skipped
- **Writes data:** No
- **Automated:** `keys.spec.ts`
- **Reviewed:** no

**Steps**

1. Look at the floor before touching it.
   - Expected: there is no "Reset view" button
2. Drag the floor a hand's width to the right.
   - Expected: the label over Line 1 moves with it, and the button "Reset view" appears
     (bottom right on a laptop, on the board's top edge on a phone)
3. Click "Reset view".

**Expected**

- The label over Line 1 glides back to where it was, and the button is gone


### 7.3 With "reduce motion" on, the camera does not fly in when a line starts

- **Source:** KAI's decision, 20 Dec 2026: the system setting "reduce motion" already stilled
  the page's own animations, but the camera still flew to the drill and back, and the
  machines still dropped in at the opening. Now the camera is put in place and the machines
  stand at once
- **Starting state:** a browser with "reduce motion" on, a new shop with the tour skipped
- **Writes data:** No
- **Automated:** `keys.spec.ts`
- **Reviewed:** no

**Steps**

1. Start the Halden Aero order with four 10 mm holes (as in 3.1, steps 1-3).
2. Wait two seconds.

**Expected**

- The label over Line 1 ("0/8", then counting) is where "Idle: pick an order" was: the
  camera has not moved

## 8. Progress

- **Related to:** Growing the shop

### 8.1 The level opens what the next levels need and bring, and the last deliveries

- **Source:** KAI's decision, 20 Dec 2026: the only word on how to level up was a line inside
  the shop, and nothing listed what a level brings or what the shop had delivered
- **Starting state:** a new shop with the tour skipped
- **Writes data:** No
- **Automated:** `progress.spec.ts`
- **Reviewed:** no

**Steps**

1. Click the level, top left ("Level 1" on a laptop, the star and "1" on a phone).
   - Expected: a panel titled "Level 1" opens and says "Reputation 0 of 3 for level 2."
   - Expected: under "Next levels", "Level 2" needs "3 reputation" and brings "Mill, Line 2,
     Drill Mk II, orders for links"
   - Expected: under "Last deliveries" it says "None yet. Open an order on the board to make
     your first."
2. Press Escape.

**Expected**

- The panel closes

**Other words in the panel**

- Under the reputation line, always: "An order delivered on time earns 1 reputation, or 2
  when the part is at least 10% under its weight limit. A late order costs 1."
- For a level that brings nothing to the shop and no new part: "Bigger orders that ask for
  more"
- At the top level: "Reputation 50. This is the top level." (with the shop's own figure), and
  no "Next levels"
- Under "Last deliveries", newest first, up to five: the client, "on time" or "late" (in red),
  and the payment, for example "+$207"

### 8.2 Reaching a level says what it brings

- **Source:** KAI's decision, 20 Dec 2026: the message for a new level listed the shop's new
  upgrades but not the faster machines or the new kinds of part; now it lists what the
  progress panel listed for that level
- **Starting state:** a new shop with the tour skipped; the spec then raises the shop's
  reputation to 3 through the game's test handle
- **Writes data:** No
- **Automated:** `progress.spec.ts`
- **Reviewed:** no

**Steps**

1. The shop's reputation reaches 3.

**Expected**

- A message says "Level 2" and "Now in the shop: Mill, Line 2, Drill Mk II. New orders: links"
- The level, top left, shows "Level 2" ("2" beside the star on a phone)

