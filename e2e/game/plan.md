# Kerf: test plan

The machine-shop game at kerf.darrenseet.com (local for now): opening, the design bench,
production and payment, the shop, and the guided tour. Darren delegated the design on 19 Dec
2026, so these scenarios record KAI's design decisions. Darren reviewed section 5 on 20 Dec
2026; sections 1 to 4 are not reviewed yet. The specs in this folder automate them.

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
  "23 models, 80 parts, 8,172 triangles: built by Sculta in your browser"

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
   - Expected: "Thinnest wall" shows "5.0 mm"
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

- "Thinnest wall" shows "2.2 mm" and its note says "Under 3 mm: too thin"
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

## 5. The guided tour

- **Related to:** First visit

The tour has eight steps. Each card shows "Step n of 8", a title, a line or two of text and
"Skip tour". It rings one thing on screen and never stops the player clicking anything else.
Steps 2, 3, 4, 6 and 8 move on when the player does what they ask; steps 1, 5 and 7 have a
button. Where the player is decides the step, not a counter, so going back (closing the bench,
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
- **Reviewed:** yes (Darren, 20 Dec 2026)

**Steps**

1. Click "Show the tour".

**Expected**

- The card shows "Step 1 of 8" and "Welcome to Kerf", and the tip "Start here: open this
  order" is hidden while the tour runs
