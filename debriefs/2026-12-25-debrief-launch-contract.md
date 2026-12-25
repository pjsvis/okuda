---
type: Debrief
callsign: DBF-LAUNCH-CONTRACT
date: 2026-12-25
tags: [pair, clone, colour]
agent: pi (pjs, ws-eba1)
environment: local
briefs: [BRF-LAUNCH-CONTRACT]
---

# Debrief: The launch contract — the measurement moves, the ground travels, the launch line tells the truth

## Accomplishments

- **Phase 0 before anything moved** (`tmp/phase0/`): the four ladder readings and
  a `--no-color` render, captured so every later phase had a referee. Every diff
  came back empty: `just surface`, Contrast, Lightcard and Headroom byte-identical
  across the move, and the no-color render identical between the built binary and
  the source.
- **Phase 1** (`src/pair.ts`): `luminance`, `ratio`, `oklch`/`oklchL` moved out of
  `scripts/contrast.ts`, which now re-exports them; the card's `paintLine` became
  `pairLine`, so the one painting rule is one function. `tests/pair.test.ts` pins
  the *identity* of the re-exports, not merely equal numbers.
- **Phase 2**: `--pair '#bg/#fg'` and `OKUDA_PAIR` paint the ground and the body
  ink per line, re-applying after every reset; the receipt rides the identity
  line and only when declared. Three refusals: malformed pair names the shape,
  no-color retires the pair and its receipt, `--tui --pair` says where the ground
  actually lives.
- **Phase 3**: one absolute document up front, the cwd written into every launch
  line — tmux, ghostty (the `cd` it never had), the `cmd` template's `$2`, the
  editor paths, and the TUI's legacy fallbacks. Two fields, not three.
- **Phase 4** (built 2026-11-13) now has its determinism answered: the pin's id
  is `stableUuid` over the rung and the pair, identical across runs. What remains
  is the host's answer, which is one relaunch the operator owns.

## Problems

- **Three gates fired for reasons that were not the change**, and each is a
  reminder that a manifest is a second copy of the tree: `FAMILY.md` needed the
  new `src/pair` row, `seams.ts` needed a policy rung for `OKUDA_PAIR` (a new
  inbound crossing is exactly what that gate exists to catch), and the receipt
  elided at 40 columns — which is correct behaviour (`ADR-UNIVERSAL-ELISION-050`)
  and made a lazy test assertion wrong.
- **`just headroom` does not run bare.** The brief lists it as a Phase-0 command
  without arguments; it refuses and names the three ways to supply a pair. The
  control was taken at `--rung 0` and the deviation recorded rather than
  discovered silently later.
- **`screencapture` is unavailable to an agent session** ("could not create image
  from display"). The histogram control the brief calls the *real* instrument is
  therefore the operator's, and the brief now says so.

## Lessons Learned

- **A move is proved by the outputs, not by the tests.** Phase 1's referee was
  four documents that never mention `pair.ts`; the unit tests would have passed
  with a rounding change nobody asked for. Capture the controls *first*, diff
  after — the empty diff is the evidence.
- **An override must retire, not remain unspent.** Every way the pair could fail
  to reach the bytes now says so: no colours means no pair means no receipt, and
  the TUI refuses rather than quietly using the host's ground. A declaration
  silently dropped is a ground the reader did not get.
- **The launch line is a contract about someone else's directory.** Both facts —
  the document and the cwd — have to be *written*, because a pane inherits
  neither the environment nor the shell's position.

## Left open

- **The install control**: `just pin-install` → quit Rex → write → read back →
  relaunch. It answers whether the host performs the pin and whether
  `paletteGenerate` fills the 16 ANSI slots; neither can be answered from inside
  okuda, which is why the acceptance test is a screenshot histogram.
- **The editor integrations' cwd**: fixed here because they carried the same
  missing `cd`, but `88`'s contract has not been re-read since — the hint and the
  editor's own directory are two facts, and only one of them was in scope.
