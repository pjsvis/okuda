---
type: Debrief
callsign: DBF-KEYMAP-SUBTRACTION
date: 2026-12-25
tags: [keymap, input, frames, dogfood]
agent: pi (pjs, ws-19c7)
environment: local
briefs: []
---

# Debrief: The keymap subtraction — one key, one unit, and the latch that made a motion deaf

## Accomplishments

- **The latch is verb-classed** (`85b2802`): `bufferAfterPair` keeps the
  one-shot latch for digits (`99` clone, the spray it was built for) and clears
  it for brackets. `]]` walks, `[[` retraces, and the run buffer stays
  verb-agnostic — the caller reads the pair, as its doc always said.
- **The modes are gone** (`f33d326`, `ADR-KEYMAP-SUBTRACTION-099`): `renderMode`,
  the `frame`/`slide` verbs, and the `down`/`up` actions are subtracted;
  `j`/`k` and the arrows are the line, `␣`/`b` and the Pg keys are one glass
  page (height−1 with the seam overlap, now in every case rather than only
  inside the mode nobody used). `01` and `02` return to the reserved pocket.
- **The journey is an assertion now** (`72e728c`):
  `tests/frames-journey.test.ts` chains the real seam end to end and asserts
  the landing for k presses, the row-0 property the scan consumes, and the
  retrace.
- **The chord is dogfooded on the glass** (`5373d86`): `just dogfood-frame`
  drives a generated seven-frame fixture on a pty, one tap per read. Exit 0
  here, exit 12 on a binary built from the commit before the latch fix.
- **The demo's walk reads the registry** (`0174096`), so an archival cannot
  kill it — and behind it, a real defect fixed (`40cd2c1`): the cited-path
  regex dropped a leading dot, so every `.archive/…` citation gilded and wired
  as `archive/…`.

## Problems

- **A test pinned the defect.** `tests/input-seam.test.ts` asserted *"a held
  bracket fires once, not a stream — the latch spans reads"*: the bug was
  written down as the contract, in the file that exists to catch exactly this
  class. A test can be the defect's alibi.
- **The units were green and the entry point was dead** — the demo's third
  appearance of BRF-SEAM-AUDIT's lesson in one session. The fix was to walk in
  the test, not to render a row.
- **Two docs had drifted against the code**, both in the keys most likely to
  be pressed first: `docs/keyboard-dogfood.md` still listed `10` as the edit
  verb four keys after it moved to `88`, and its mode rows described an
  actuation that no longer existed. The living instrument is the one nobody
  re-reads.

## Lessons Learned

- **A motion is not a digit.** The latch's rule was right and its *placement*
  was wrong: `]]` was put in the one-shot slot for looking like a digit, and
  became unrepeatable by placement rather than by decision. The general form:
  **the class of a thing is not its spelling.**
- **A convention is justified by the hand, not by history.** The operator's
  reading of `]]` after the fix (2026-12-25): *the right-hand bracket is
  forward for a left-to-right reader* — a perceptual property, true before the
  subtraction and hidden by it. The confusion the modes produced was named
  precisely: *between modes and keystrokes*. That is the cost of hidden state:
  the reader cannot tell which layer refused them.
- **The fixture is part of the dogfood.** The ticket's dependency chain said
  the demo would serve as the fixture; the demo is a menu, with one heading.
  A dogfood that drives a document the silo edits fails for reasons that are
  not the feature's — so the dogfood now generates its own.
- **A patch tail is a claim about a document's height.** "Row 0 is a heading"
  holds only while a full glass exists below the heading; at the tail the clamp
  wins. Writing that into the test, rather than weakening the assertion, is what
  keeps the property worth asserting.
- **Subtraction is cheaper before the fingers learn.** The modes were never
  dogfooded and cost four dispatch branches, a hidden jump and a silent
  side-effect (`02` cancelling `03`); they were removed for the price of one
  ADR and two doc edits.

## Left open

- `HINTS` (`src/tui.ts:293`) carries no mode wording and needs none, but it
  cannot fit the units either: 76 of 80 columns, and `line`/`page` would cost
  nine. So the units live on `docs/keymap.md` alone, and the footer keeps the
  key names. If a unit is ever wanted in the footer, something else must go
  first — the row is at its budget, not at its judgement.
- `99` clone has no pty dogfood (it spawns a terminal); `dogfood-pending` is
  the safe instrument that touches it, and it still passes with the digit latch
  intact.
