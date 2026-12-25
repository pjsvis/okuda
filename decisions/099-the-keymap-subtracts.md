---
type: ADR
callsign: ADR-KEYMAP-SUBTRACTION-099
date: 2026-12-25
---

# Decision: One key, one unit — the modes are subtracted

**Date:** 2026-12-25
**Status:** Accepted
**Enforced by:** `tests/keygrammar.test.ts` (`01` and `02` resolve to `null`, and
the reserved-pocket enumeration includes them) and `tests/keymap-doc.test.ts`
(the page's rows ARE the bindings table, both directions — a mode row without a
binding fails the referee).

## Context

`01` frame mode and `02` slide mode were an early over-engineering step
(`ADR-031`, 2026-09-05). Neither was ever dogfooded, and measured on
2026-12-25 both were degenerate:

- **Nothing was gated by a mode.** `renderMode` was read at four sites, all in
  one switch. Not by paint, not by layout, not by the input path. A mode was a
  stride selector.
- **Frame mode bought one distinction** — whether `j` was a line or a page —
  and duplicated half the key set to buy it. On a 22-row viewport `01` then `j`
  and `01` then `␣` landed on the same line; likewise `k` and `b`.
- **The modes were in the wrong class.** `01`/`02` are neither a doubled pair
  (the actuator class) nor a mixed pair ≥ `VECTOR_MIN` (the address class): they
  were verbs parked in the reserved address pocket, the only keys in the product
  whose spelling did not predict their class.
- **`01` carried a hidden jump** — entering frame mode snapped the viewport to
  the current frame's header — behaviour `[[` already has.
- **`02` cancelled `03`**: `slide` set `frozen = false`, a mode silently
  extinguishing an unrelated latch.

The operator's dogfood is the general lesson, and it is the admission rule this
ADR keeps: the modes were **specified, not derived** — a taxonomy (line / page /
paragraph / frame) supplied before anyone pressed a key.

## Decision

**Subtract `renderMode` and the verbs `frame` and `slide`.** One rule, no
exceptions: doubled pair = actuator, mixed pair ≥ 12 = address, `00`–`10` = the
reserved pocket. `01` and `02` simply return to a pocket that already held
`04`–`10` — nothing was re-reserved.

    j/k, arrows   line
    ␣/b           page — height−1 with STEP_OVERLAP
    }/{           paragraph — the VI stride
    ]]/[[         frame — header-to-header, may gap, honest because named

**The behaviour change is `␣`/`b`:** they now step height−1 with the one-line
overlap in every case, where slide mode used the full height with no overlap.
That is the house's *overlap, not gap* rule (`src/frames.ts:73`) applying to the
key everyone uses, instead of only inside the mode nobody used deliberately. Not
a regression.

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| Keep the modes, document them better | Four reads, one distinction, and a key set that means different things before and after a prelude. Documentation cannot make hidden state visible. |
| Move `01`/`02` into the doubled-pair actuator pocket | They are single-digit tokens; the pocket is defined by key SHAPE. Recycling a reserved address is an ADR-level act (`ADR-032`), and these tokens were never addresses in use. |
| Keep frame mode only (the one with a real behaviour) | Its one behaviour is `[[`'s first case, and its `j` is `␣`. A mode whose keys are all aliases is a second spelling, not a second unit. |
| Leave it alone — nobody has complained | The measured defect is not a complaint; it is a key set twice the size of the job, with an unpinned meaning. Subtraction is cheaper now than after fingers learn it. |

## Consequences

**What became easier:**

- **One sentence describes the motions**: the unit is the key's. A reader who
  presses `j` after a jump gets the same delta as before it.
- **The chord's direction is read off the hand.** `]` is the right-hand bracket
  and right is forward for a left-to-right reader, so `]]` needs no legend and
  no history — it had that geometry while the modes were still in the way. The
  operator's verdict after the subtraction (2026-12-25): *"everything seems
  more sensible and predictable now"*, and the confusion it replaces was named
  exactly: *"between modes and keystrokes"*.
- **`␣`/`b` never hide a seam line**, in every document and every prelude.
- **Two fewer verbs** in the grammar, the dispatch and the page that referees
  them — and `01`/`02` stop being the one pair of keys whose spelling lies about
  its class.

**What became harder:**

- **Nobody can slide the document under a fixed glass.** The frame-as-filter
  argument (`docs/2026-09-05-frame-as-shite-filter.md:41`) leaned on `[02]` as
  the escape hatch for an over-tall section. With the modes gone, an
  "un-inspected content" opt-in would be a *verb* (a toggle, not a remap) — it
  is not built here, and that doc stays as the dated record of the argument.
- **The single-digit pocket is wider** and will look emptier until something is
  admitted into it.

**Constraints this imposes:**

- **A binding is admitted when a dogfood session presses it.** The falsifier is
  *nobody pressed it in a month*; a binding whose only user is its own
  documentation is the default shape in keymap form. Written into the page's
  binding discipline (`docs/keymap.md`), because this ADR is its origin.
- **The keymap page is the referee, not the memory.** `tests/keymap-doc.test.ts`
  reads the page's tables and compares them with `KEYBINDINGS` in both
  directions: a stale row is a red test, not a stale doc.

## Related

- `ADR-031` — the control plane this amends
- `ADR-032` — the doubled-pair canon; the pockets and their discipline
- `docs/keymap.md` — the living map, and the admission rule this ADR cites
- `src/keygrammar.ts` — the bindings table (data, not dispatch)
- `docs/2026-09-05-keyboard-controls.md` — the dated design record; left as
  written, because the history is the record's job
