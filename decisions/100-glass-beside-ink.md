---
type: ADR
callsign: ADR-GLASS-BESIDE-INK-100
date: 2026-12-29
---

# Decision: The glass sits beside the ink, and the projection names roles rather than hues

**Date:** 2026-12-29
**Status:** Accepted
**Enforced by:** `tests/frame.test.ts` — no glass colour repeats an ink role,
the frame's pair is the ladder's rung, every identity role is placed or declared
dropped, every claimed lift is brighter in both L and ratio, and `just palette`
exits non-zero when any of it stops holding.

## Context

`BRF-PALETTE-SOURCE` was written to give the palette one home before two targets
(Ghostty/Herdr, Rex) are generated from it. Writing the projection exposed the
shape question the brief had answered on aesthetic grounds, and the code answered
it on measured grounds. The brief proposed a single file with a `frame` section
and a `@hue` naming layer; both are refused here, for reasons that only appeared
when the table met its consumers.

The brief also carried a number that does not belong to this house: a 4.5:1
minimum for ANSI slots, lifted from WCAG's AA body-text rule. This silo's floor
is `FLOOR = 3` (non-text marks) with prose at `FLOOR_PROSE = 7`, both calibrated
on this palette, and `muted` ships *below* both on purpose.

## Decision

**The glass is a sibling file to the ink table, and the projection is one table
naming ink roles and glass keys by position — no hue-name layer, no lift to a
threshold this house does not use.**

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| One file, nested (`{ink, frame, hues}`) | Five consumers iterate the ink table as `role → hex` and paint what they find (`scripts/lightcard.ts:160`, `:232`, `:326`, `scripts/html-palette.ts:18`, `scripts/contrast.ts:489`). A nested object in the same file is `ratio()`'d as though it were a colour — a schema migration plus a filter in six places, bought for file count. The split is by object (ink on an unknown ground / the glass itself), which is a reason; "one file" is a preference |
| An `@hue` section (`amber → badge-bg`), ink roles referring to it | ANSI's **position is the vocabulary**: slot 3 is yellow in every terminal that exists. A hue table's only reader would be the projection that already knows the slot number, so it is a synonym layer paying nothing back — and every synonym is one more name that can disagree with its referent |
| Lift slot 5 (`state-parked`, 4.16:1) to 4.5:1 | 4.5 is WCAG's AA body-text number; this house's floor is 3 and its prose band is 7, both measured against this palette. 4.16:1 clears the house floor, and moving the identity hex to satisfy an external constant would make the frame's arithmetic and every document's arithmetic disagree by a scale the house already resolved. Withdrawn: the lift I recommended before the table existed |
| Store the six brights again in the frame (including `quiet`, `bright`, `brights.yellow`) | Three of them *are* ink roles (`muted`, the ink, `state-todo`). The gate caught the duplication on the first run: "identity role state-todo is in no slot and in no drop list". The rule that replaced it — **the glass holds only the keys a theme has that no ink role fills** — is now a test |
| A target registry (`emit(target)`) | Two targets, none foreseen. The invariant worth generalising is `slot → source`; a third target's shape is unknown until it exists, and a dispatcher paid for now is the default shape |

## Consequences

**What became easier:**

- The frame is a reading, not a document: `just palette` prints sixteen slots with
  ratio and L, the exemptions that let two of them sit under the floor, the four
  keys outside the slots, and the two identity hues no 16-slot frame can hold.
- The generators are now trivial to write, and they cannot carry a hex of their
  own: `resolveFrame()` hands an emitter `{slot, hex}` and nothing else.
- A palette move announces itself: the identity hexes are asserted in one test,
  so changing `state-todo` fails there before it changes a terminal silently.

**What became harder:**

- Two files where there was one, and the division needs its rule stated wherever
  someone adds a colour: *if the ink table can hold it, the glass must not*.
- The brights are **recorded, not derived** — the derivation that produced them
  was never committed (`machines/…/themes/okuda/colors.toml:29`). The frame can
  claim only that each bright is a lift (higher L, higher ratio) of its family;
  it cannot re-derive the value, and it says so rather than shading the blank.
- `FLOOR` moved from `scripts/contrast.ts` to `src/pair.ts` (re-exported, so no
  caller changed) because a `src/` module cannot import a script without dragging
  a CLI's `main` in. The referee held: `just contrast`, `just surface`,
  `just lightcard --rung 8` and a `--no-color` render are byte-identical across
  the move.

## Constraints

- **The projection is the only table.** A target's emitter may not hold a hex,
  a role name, or an ordering of its own.
- **A slot under the floor says why.** Silence is a defect, and the gate names it.
- **The brights' claim is the lift, not the value.** No document may present the
  brights as derived from this repo until a derivation is committed here.
- **Two drops, named.** `heading` and `table-header` have no slot; they survive
  in a theme that has non-ANSI keys (Omarchy's `accent`, `brown`) and are
  inexpressible in a bare Ghostty config.

## Related

- `briefs/2026-12-29-brief-palette-source.md` — the brief this executes, revised
  in part by this decision
- `decisions/092-the-pair-has-a-home.md` — the pair lives with the glass
- `decisions/093-herdr-is-the-reference-host.md` — the host the libghostty
  projection serves
- `decisions/073-the-glass-inks.md` — why prose ships empty and the glass
  supplies the ink
- `src/frame.ts`, `src/palettes/okuda-glass.json`, `scripts/palette.ts`,
  `tests/frame.test.ts` — the decision, its artifact, its reading, its gate
- `machines/…/themes/okuda/colors.toml` — the unreproducible derivation whose
  identity hexes the frame now holds in this silo
