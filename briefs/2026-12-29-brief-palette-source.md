---
type: Brief
callsign: BRF-PALETTE-SOURCE
---

# Brief: One palette, two projections — the canonical frame and the ANSI slots generated from it

**Date:** 2026-12-29
**Status:** In Progress
**Revised in part, 2026-12-29** — `ADR-GLASS-BESIDE-INK-100`. Writing the
projection answered three questions the brief had settled on aesthetics, and the
answers came from the code and the palette's own constants. (1) The glass is a
**sibling file** (`src/palettes/okuda-glass.json`), not a `frame` section inside
`src/palettes/okuda.json`: five consumers iterate the ink table as `role → hex`,
so a nested object there is `ratio()`'d as a colour. (2) There is **no `@hue`
layer** and no `@`-references: ANSI's position *is* the vocabulary, so the
projection names ink roles by slot and a synonym table would have no second
reader. The `@`-resolver this brief budgeted for is not built, and none is
needed. (3) The 4.5:1 threshold is **withdrawn** — this house's floor is 3,
prose is 7, and slot 5 clears the floor at 4.16:1, so `state-parked` is not
lifted.

## Context

okuda's colours exist in four places and only one of them is reproducible: the
renderer's ink roles (`src/palettes/okuda.json`), the ground ladder
(`scripts/contrast.ts:47`), a paste-me Ghostty snippet gated against that ladder
(`docs/2026-10-28-ghostty-ground.conf`, pinned by `tests/contrast.test.ts:31`),
and — outside this silo — an 18-role Omarchy theme whose *derivation script was
never committed* (`machines/…/themes/okuda/colors.toml:29`: *"Derivation script
ran 2026-11-15"*; `machines/scripts/` holds six scripts, none of them that one).
So the only artifact that carries our identity into a terminal is a copy of a
hand-run whose inputs and method are prose in a comment.

The operator's warrant, 2026-12-29: *"a single source of truth for our okuda
palette … then we can generate themes for each of our targets — currently Ghostty
and Rex; herdr is just a host for Ghostty; we do not envisage any other terminals
or agent containers."* That is an operator call, so this brief takes no ledger
entry (`ADR-IDEA-LEDGER-064`).

## Objective

One canonical file declaring the okuda frame and its hues, from which okuda
generates a Ghostty palette (which also serves Herdr) and a Rex theme, so the
identity has one home and every target is a projection of it rather than a copy.

## Evidence

**The target axis is a *format*, not a product.** Herdr vendors libghostty — its
bundle's `THIRD-PARTY-NOTICES` carries `vendor/ghostty`,
`crates/ghostty-sys/Cargo.toml` and `libghostty`
(`~/Applications/Herdr.app/Contents/Resources/THIRD-PARTY-NOTICES`), and its
theme files are the same shape as Ghostty's (`background`, `foreground`,
`cursor`, `ansi[16]`). One projection, two wrappers (`.conf` keys, JSON object).
Rex is the only genuinely different encoding.

**Rex's authoring format, read from the app** (Rex 1.0.2,
`/Applications/Rex.app/…/SuperUI_SuperDesignTokens.bundle/Contents/Resources/themes.json`,
41 themes): `source` carries `background, foreground, cursor, cursorText,
selectionBackground, selectionForeground, ansi[16], paletteGenerate,
paletteHarmonious, paletteBase, paletteOverrides`, and `displayP3` carries the
same keys as `color(display-p3 r g b)` strings. The *stored* shape (numeric
colour object + `srgbFallback`) is already produced by `colour()`
(`scripts/rex-theme.ts:78`), and an app-authored entry on this machine
(`Alpine Milk (Duplicated)`) proves a 16-slot array round-trips.

**The palette, projected and measured** against rung 8's ground (`#221f1c`,
ink `#d6cfc4`, 10.60:1), with this silo's instrument (`ratio`, `oklchL`):

| slot | canonical | hex | ratio on ground |
|---|---|---|---|
| bg | ground | `#221f1c` | — |
| fg | ink | `#d6cfc4` | 10.60 |
| 0 | ground | `#221f1c` | — |
| 1 | red | `#ff5555` | 5.22 |
| 2 | green | `#5fd35f` | 8.56 |
| 3 | amber | `#ffaa00` | 8.59 |
| 4 | blue | `#5e8bbf` | 4.62 |
| 5 | magenta | `#a06fa8` | **4.16 ✗** |
| 6 | cyan | `#66ddff` | 10.42 |
| 7 | ink | `#d6cfc4` | 10.60 |
| 8 | quiet | `#445566` | 2.14 (by design) |
| 9 | red bright | `#ff6462` | 5.66 |
| 10 | green bright | `#6de06c` | 9.78 |
| 11 | yellow (ceiling) | `#ffe066` | 12.58 |
| 12 | blue bright | `#6e9cd1` | 5.73 |
| 13 | magenta bright | `#b583bd` | 5.42 |
| 14 | cyan bright | `#7bf6ff` | 12.86 |
| 15 | bright ink | `#d6cfc4` | 10.60 |
| selection | selection | `#3a3633` / ink | — |

Two facts the table settles: **magenta misses 4.5:1** (lifted at held `{C,h}` to
`#a675ae`, L 0.632, 4.51:1), and **eighteen roles do not fit in sixteen slots** —
`brown #c8b878` (a table-header ink, not an ANSI colour) has no slot, and amber
`#ffaa00` and the ceiling yellow `#ffe066` contend for 3 and 11. The drops get
names, not a fold.

**Ten of the twelve identity hexes in the Omarchy theme are already ink roles**
(`heading`=`accent` `#99ccff`, `alert`=`red`, `state-ok`=`green`,
`state-todo`=`yellow`, `badge-bg`/`diagram-arrow`=`orange`, `link`=`cyan`,
`diagram-border`=`blue`, `state-parked`=`magenta`, `muted`=`muted`,
`table-header`=`brown`) — so the canonical table is not new material. What is
genuinely missing from this silo is the **frame** (ground, ink, cursor,
selection, quiet, bright) and the **brights**, which exist only as that
uncommitted derivation (`colors.toml:29`, *"brights lifted per family by
ristretto's measured deltas"*).

**One refusal this brief repeals.** `scripts/herdr-theme.ts:13-17` pins the
surface and leaves the 16 slots alone — *"a tool that replaced the sixteen slots
would be deciding things it has no evidence about."* The reason was the absent
derivation. With the frame and the brights on the record and in a gated file, the
evidence exists and the refusal is spent. That reversal is an ADR, not an edit.

## Scope

**In:**

- `src/palettes/okuda.json` as the canonical file: the existing 25 ink roles
  unchanged at their keys, plus a `frame` section (ground, ink, cursor,
  selection, selectionInk, quiet, bright) and `hue` entries, with ink roles that
  name a hue referring to it (`"@amber"`) so a hex is written once. Resolution
  lives in one loader (`src/palette.ts`); the flat `~/.config/okuda/palette.json`
  override grammar is unchanged.
- One projection table — slot → canonical name — as the only place the ANSI
  order is stated, consumed by both emitters.
- `just palette` — the canonical table and the projection with ratios, on stdout.
- `just palette --emit ghostty` — a Ghostty theme file (background, foreground,
  cursor-color, selection-background/foreground, `palette = 0..15`), and
  `--emit herdr` — the same sixteen slots in herdr's JSON wrapper.
- `just pin --palette okuda` (inside `scripts/rex-theme.ts`) — 16 slots,
  `cursorText`, selection pair, both spaces per colour, `paletteGenerate: false`.
- Tests: the projection's arithmetic, the drop list, idempotence of the emitted
  bytes, and the drift gate below.

**Out, deliberately:**

- **A target registry.** Two targets, two branches. A plugin table for N
  hypothetical hosts is the default shape (a product cycle's modal answer) paid
  for by a problem we do not have; a third target's shape is unknown until it
  exists.
- **Authoring in Display P3.** The canonical is sRGB hex, because `ratio` and
  `oklchL` are defined on sRGB and every number in `docs/` is about those hexes.
  P3 is *derived* per target (`srgbToP3`, `scripts/rex-theme.ts:67`). Canonical
  in P3 would make the measurement a second derivation of a colour nobody
  declared.
- **Agent chrome.** `cool-pi-extensions/themes/okuda.json` and its
  `herdr/okuda-theme.toml` indigo panel family are a different object (agent
  UI, another silo). Named here so nobody merges them later by accident.
- **Repairing Rex's slot.** Upstream, and already on the record with its
  receipt (`decisions/093-herdr-is-the-reference-host.md`). This brief generates the
  artifact; it does not claim the host holds it.
- **A second ground.** The canonical frame is rung 8. Rungs 1–9 stay `PAIRS`,
  and `--rung` on the emitters moves the frame only, not the ink roles.
- **Fonts.** In no file, ever.

## Preconditions

- [ ] `just check` green before anything moves — the control. In particular
      `tests/contrast.test.ts:31` (the rung snippet still matches `PAIRS`) and
      `tests/ansi-palette.test.ts` (the ink roles).
- [ ] The canonical file's current shape is recorded: `sha256` of
      `src/palettes/okuda.json` and the emitted `just palette` table to `tmp/`.
- [ ] **Operator's call, named:** magenta stays a declared 4.16:1 exception, or
      lifts to `#a675ae`. The brief is executable either way; the exception list
      is where the answer lands.
- [ ] Herdr's vendored libghostty is confirmed on the machine being built for
      (done above; re-read if the version moves).
- [ ] Rex's `Workspace.darkThemeID` reading is taken *at the time of delivery*,
      because that is the fact that decides whether the Rex artifact ships as a
      claim or as a waiting artifact.

## Work Plan

**Phase 0 — controls.** `just check`; `sha256 src/palettes/okuda.json`; `just
palette` does not exist yet, so the control is the ratio table in Evidence,
recomputed and diffed; `just ground` and `just contrast` to `tmp/`.

**Built 2026-12-29 — phases 0–2 land, and nothing is claimed beyond them.** The
controls are in `tmp/phase0-palette/` (`okuda.json` sha256 unchanged;
`just contrast`, `just surface`, `just lightcard --rung 8` and a `--no-color`
render byte-identical after `FLOOR` moved into `src/pair.ts`).
`src/palettes/okuda-glass.json` holds eleven colours — the ground, the ink, the
cursor and its text, the selection pair, and five brights — and holds *no hex an
ink role already owns*: the gate's first run caught `quiet`, `bright` and
`brights.yellow` as second copies of `muted`, the ink and `state-todo`, and they
are gone. `just palette` prints the sixteen slots with the reading that earns
each one, the two sub-floor exemptions quoting the house's own reason, the four
keys outside the slots, and the two identity hues a 16-slot frame cannot hold
(`heading`, `table-header`). `tests/frame.test.ts` (15 cases) pins the split, the
ladder agreement, the drops, the identity hexes and the lift claim, with two
controls that prove each gate can fail. Phases 3–5 (the libghostty emitters, the
Rex blob, the machines crossing) are **not started**.

**Built 2026-12-29 — phases 3–5 land, and delivery is still the host's to give.**
`just palette --emit ghostty | herdr | omarchy` prints three artifacts from one
projection and **writes no file**; each declares its losses on stderr, where the
operator reads them at the moment of the paste. The Ghostty and Herdr artifacts
are read back by the silo's own instrument — `just themes <dir>` reports both at
`#221f1c/#d6cfc4`, 10.6:1, readable and navigable — and their sixteen hexes are
compared to each other in a test rather than asserted in prose. Herdr's two lost
keys (`cursorText`, `selectionInk`) are named; Omarchy's five missing ladder keys
are named as missing rather than invented, which is what makes its artifact a
derivation instead of a copy. `just pin --palette okuda` authors the sixteen
slots with P3 plus sRGB fallbacks and `paletteGenerate: false`, keeps the thin
pin's id so a re-run replaces rather than appends, and refuses a rung that is not
the frame's. Delivery is now printed, not promised: `deliveryLine` reads the
slot live and reports NOT HELD, because `Workspace.darkThemeID` still names
`merino-dark`. The crossing to
machines is **instrumented, not performed**: `--emit omarchy` produces what
machines needs to derive its theme, and the commit into that silo is the
operator's.

**Phase 1 — the canonical file.** Add `frame` and `hue` entries to
`src/palettes/okuda.json`; ink roles that name a hue become `"@name"`; the
resolver in `src/palette.ts` expands them at import. Referee: every rendered hex
and every ratio table in the repo is byte-identical (`tests/ansi-palette.test.ts`,
`tests/legibility.test.ts`, `tests/omarchy-theme.test.ts` unchanged and green).

**Phase 2 — the projection.** One table (`slot → canonical name`, 0–15), the drop
list (`brown`, and the amber/yellow collision's resolution: amber at 3, ceiling
yellow at 11, with the consequence written down), and `just palette` printing it
with `ratio`/`oklchL` per slot. No emitter yet — this is the part every target
shares, proved on its own.

**Phase 3 — the libghostty projection.** `--emit ghostty` and `--emit herdr` from
the phase-2 table. Byte-idempotent; the emitted `.conf` is checked by
`just themes <dir>` against the corpus reader the silo already has.

**Phase 4 — the Rex projection.** `scripts/rex-theme.ts --palette okuda`: 16
slots, selection pair, `cursorText`, P3 + sRGB per colour, `paletteGenerate:
false`. Tests pin the slot count, both spaces, and the deterministic id. Delivery
waits on the host holding a selection — the receipt is
`ADR-HERDR-REFERENCE-093`, and until it is contradicted the artifact ships to the
array without a claim.

**Phase 5 — the crossing.** machines' `colors.toml` becomes a derived copy. okuda
prints what it wrote, where it landed, and that machines owns the commit (the
seam rule, `AGENTS.md`); the machines-side change is the operator's to make.

## Acceptance Criteria

1. `just check` green, and the phase-0 artefacts byte-identical after phase 1.
2. **One home for each hex.** For each of the twelve identity hexes, one
   occurrence in `src/palettes/okuda.json`; nothing outside the canonical file
   and the generated artefacts carries a second copy.
3. **The projection is a table, not a recital.** `just palette --emit ghostty`
   emits exactly 16 `palette = N` lines plus background, foreground, cursor and
   the selection pair, and every emitted hex equals the canonical entry it names.
4. **Every slot is legible or excepted.** Each of slots 1–7 and 9–15 meters
   ≥ 4.5:1 against the emitted ground, or appears in a declared exception list
   with its reason; slot 8 is on that list by design.
5. **The drops are named.** The emitter prints the roles it did not place, and a
   test asserts the list is exactly those roles.
6. **Herdr and Ghostty agree.** `--emit ghostty` and `--emit herdr` produce the
   same sixteen hexes; a test compares them rather than asserting it in prose.
7. **The Rex artifact is complete and honest.** 16 `ansi` entries, each with
   `display-p3` values and an `srgbFallback`; `paletteGenerate` false; an id
   stable across runs; and the delivery claim withheld while
   `Workspace.darkThemeID` is not the emitted id.
8. **Nothing new at runtime.** No state file, no network, no write outside the
   named artefacts; `just palette` writes nothing without `--emit`.

## Notes

- **The Rex slot is the delivery gate, and it is live now.** Read 2026-12-29:
  `Workspace.darkThemeID = merino-dark` while `okuda rung 8 (#221f1c/#d6cfc4)`
  sits in `Workspace.customThemes`. The generator lands; the claim waits on
  the receipt in `ADR-HERDR-REFERENCE-093`. An authored palette in a slot the host unselects is decoration,
  and this silo has the receipt in its own task board.
- **Why the canonical is libghostty-shaped.** The operator's reading — Hashimoto
  leads both the terminal and the agent-host space — is confirmed by the
  artifacts: Herdr, an agent host that is our daily driver, *vendors libghostty*
  rather than reimplementing a terminal. The durable interface is therefore the
  one libghostty reads (16 slots, bg, fg, cursor, selection). Rex is the format
  that must be adapted to, not the frame we should design for.
- **`paletteGenerate` is what the ANSI slots replace.** The pin has been asking
  the host to synthesise sixteen colours from two (`scripts/rex-theme.ts:356`);
  that synthesis is unverified and unauthored. Declaring the slots makes the
  theme a declaration instead of a hope.
- **The `@reference` shape is chosen for cost, not elegance.** A nested schema
  (`{ink, frame, hues}`) would touch `src/palette.ts` plus six readers and their
  tests (`ansi-palette`, `legibility`, `omarchy-theme`, `vectors`, `lightcard`,
  `surface-panel`). Top-level `frame`/`hue` keys with `@`-references leave every
  consumer's lookup intact and put the change in one resolver.
- **The amber/yellow collision is the honest cost of sixteen slots.** ANSI's
  contract is that slot 11 is a lifted slot 3; ours are two different hues at two
  different L. Any program drawing `\e[33m` and `\e[93m` as one family will see
  the seam. Declared, not hidden — and the alternative (drop the ceiling yellow)
  costs the palette's most-used lamp.

## What changed from the first draft of this brief

| part | first draft (same day) | now |
|---|---|---|
| where the glass lives | a `frame` key inside `okuda.json` | `src/palettes/okuda-glass.json`, a sibling |
| the hue names | an `@hue` table, roles referring to it | none — the slot number is the name (`src/frame.ts`, `SLOTS`) |
| slot 5 (magenta) | lifted to reach 4.5:1 | `state-parked` at 4.16:1, above the house floor of 3 |
| the brights | six, including `brights.yellow` | five; slot 11 is `state-todo`, slot 15 is the ink |
| `FLOOR` | read from `scripts/contrast.ts` | moved to `src/pair.ts`, re-exported; referee identical |
| targets | two (Ghostty, Rex) | three (Ghostty, Herdr, Omarchy) + Rex in `rex-theme.ts` — Herdr vendors libghostty but reads a JSON wrapper, and Omarchy's keys carry the two roles ANSI cannot |

## Related

- `decisions/092-the-pair-has-a-home.md` — the pin's definition this brief
  widens (three colours → the frame and sixteen slots); the amendment is phase 4's
- `decisions/093-herdr-is-the-reference-host.md` — the host the Ghostty
  projection serves
- `decisions/073-the-glass-inks.md` — why prose ships empty and the glass
  supplies the ink
- `scripts/rex-theme.ts:78`, `:356` — `colour()`, `paletteGenerate`
- `scripts/herdr-theme.ts:13-17` — the refusal phase 3 repeals
- `src/palettes/okuda.json`, `scripts/contrast.ts:47`, `:138` — the ink table and
  its readers
- `machines/…/themes/okuda/colors.toml` — the unreproducible derivation this
  brief replaces with a committed one
- `decisions/093-herdr-is-the-reference-host.md` — the Rex drop, with the receipt
  that gates delivery of the Rex projection
