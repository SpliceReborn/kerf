# Kerf speed: test plan

How smoothly Kerf runs: frames a second on the factory floor, stalls when the bench opens or a
part is cut, and graphics memory that is never given back. Darren asked on 19 Dec 2026 for it
to feel smooth ("sluggish, clunky, laggy: not acceptable"). The specs in this folder automate
it; Darren reviewed it on 20 Dec 2026.

The numbers depend on the machine. They are set for Darren's 15-inch MacBook Air (Apple M2) at
full Retina resolution, a window of 1440 by 900 points, with the screen refreshing 60 times a
second. Before the change on 20 Dec 2026 the floor ran at 20 frames a second.

- **Project:** Kerf
- **Opened from:** the preview build the specs serve, or a dev server (`E2E_BASE_URL`)
- **Roles:** none: one player, no sign-in
- **Out of scope here:** what the game does (`e2e/game/plan.md`); how it looks (`e2e/look`)

## 1. Smooth play

- **Related to:** Speed

### 1.1 The floor keeps 60 frames a second while the first order is made at four times speed

- **Source:** Darren, 19 Dec 2026
- **Starting state:** a new shop
- **Writes data:** No
- **Automated:** `smooth.spec.ts`
- **Reviewed:** yes (Darren, 20 Dec 2026)

**Steps**

1. Open Kerf, open the Halden Aero order, drill four 10 mm holes and click "Make 8 on Line 1".
2. Click "Four times speed" and watch the floor for ten seconds.

**Expected**

- Half the frames take at most 17.5 ms (60 frames a second), 95 in 100 at most 20 ms, and
  none takes longer than 50 ms

### 1.2 A late shop with four busy lines keeps 60 frames a second at four times speed

- **Source:** Darren, 19 Dec 2026
- **Starting state:** a saved shop at level 7 with four lines, each with a mill and making an
  order
- **Writes data:** No
- **Automated:** `smooth.spec.ts`
- **Reviewed:** yes (Darren, 20 Dec 2026)

**Steps**

1. Open Kerf with the saved shop.
2. Click "Four times speed" and watch the floor for ten seconds.

**Expected**

- Half the frames take at most 17.5 ms, 95 in 100 at most 20 ms, and none takes longer than
  50 ms

### 1.3 Opening the bench and cutting never stalls a frame

- **Source:** Darren, 19 Dec 2026
- **Starting state:** a new shop
- **Writes data:** No
- **Automated:** `smooth.spec.ts`
- **Reviewed:** yes (Darren, 20 Dec 2026)

**Steps**

1. Click the Halden Aero order.
   - Expected: "Weight" shows "71.1 g" within half a second
2. Click the plate 17 mm left of centre, at the centre, 17 mm right of centre and 14 mm above
   centre.
   - Expected: after each click "Weight" changes within 150 ms

**Expected**

- No frame takes longer than 50 ms from the click on the order to the last weight

### 1.4 Using the bench does not keep taking graphics memory

- **Source:** Darren, 19 Dec 2026 ("clunky" after playing a while)
- **Starting state:** a new shop
- **Writes data:** No
- **Automated:** `smooth.spec.ts`
- **Reviewed:** yes (Darren, 20 Dec 2026)

**Steps**

1. Click the Halden Aero order and drill one hole.
2. Move the pointer across the plate and back three times, drill three more holes, then undo
   all four and drill them again.

**Expected**

- The bench holds as many shapes in graphics memory after step 2 as after step 1, give or
  take two (the shape shown and its edges)

### 1.5 It feels smooth to play

- **Source:** Darren, 19 Dec 2026
- **Starting state:** Darren's own shop
- **Writes data:** No
- **Manual only:** judging the feel needs a person
- **Reviewed:** yes (Darren, 20 Dec 2026)

**Steps**

1. Play for five minutes: pan and zoom the floor, open orders, cut, make, buy.

**Expected**

- Darren calls it smooth: no stutter when panning, cutting or when orders arrive
