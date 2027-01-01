---
type: Debrief
callsign: DBF-OWN-SURFACE
date: 2026-12-30
tags: [surface, palette, osc, tenancy]
agent: pi (pjs, ws-5cc8)
environment: local
briefs: [BRF-OWN-SURFACE]
---

# Debrief: The glass picks its card, and Gloam takes the ground — the probe decided, and the summary was wrong three times

## Accomplishments

- **The warrant was met before a line of the feature was written.** `just probe-osc
  --set` returned `OWNED-ABLE` on four hosts — Apple Terminal dark (`#212734` /
  `#e6e6e6`), Apple Terminal light (`#ffffff` / `#3a4851`), Ghostty standalone
  (`#221f1c` / `#d6cfc4`), Zed's terminal (`#32302f` / `#ebdbb2`) — every set took,
  every restore returned the host's own string, worst read 4.6 ms. Receipts:
  `docs/new/2026-12-29-probe-results.md`, summarised in the brief.
- **Phase 2a, the read** (`src/card.ts`, `src/surface-read.ts`): the chooser is a
  measurement, not a threshold — each card's ink against the reported ground,
  higher ratio wins — so there is one place a pair becomes a number and no new
  constant. `askPair` takes its ports injected, is clock-free (rounds of
  `read(ms)`, not a deadline comparison), and returns both answers or neither.
- **The light card is committed, not derived at paint time**
  (`src/palettes/okuda-light.json`): `scripts/lightcard.ts` gained `--write`, and
  its `--gate` now fails when the file drifts from `deriveLightCard()`. The
  FAMILY.md shape — derived, printed, gated — applied to a palette.
- **Phase 2b, the tenancy** (`src/tui.ts`): `surfacePlan`'s bytes, taken right
  after the ask and given back in the drain before `EXIT_ALT`; the receipt prints
  on the main screen after it. Verified by reading the byte stream through a pty:
  fg at 1914, bg at 1939, `?1049l` at 1978.
- **The refusal is scoped, not withdrawn** — `ADR-GLASS-INK-073` annotated: the
  argument it made was about a *renderer with no instantiation to bound*, and
  Gloam is an instantiation. Under a multiplexer, without a reply, or with
  `--no-own-surface`, the plan is `inherit` and the session writes no pair byte.

## Problems

- **The prediction was wrong, and it had been written down.** The brief expected
  `NO REPLY` from Apple Terminal — "the member of the family least likely to
  answer" — and printed that above the table before the row was run. It answered
  in a millisecond. Keeping the wrong expectation in the document is the only
  reason the correction is visible rather than silently absorbed.
- **Two smoke runs hung, and both were the same mistake.** The reply and a
  keystroke arrive in one read; the first version claimed the whole chunk. The
  first run ate the `q`; the silent path then hung on the first keystroke it
  swallowed. Fix: `parseOscReply` returns `end`, and the ask hands the tail back
  on **every** path, including the one where the host says nothing.
- **The three receipts all measured a dark ground**, so the run that felt like a
  green light proved capability and not value. The value case is light, and it was
  measured separately: dark card on `#ffffff` is 16 of 22 on-ground roles under
  3:1 with `state-todo` at 1.30; the light card is 1 of 22 (`muted`, by design).
- **The launcher re-enters the alt screen per document**, which retired the
  brief's "the pair is a session resource": a pair held across the loop would
  recolour fzf's ground, the one surface here that is not ours. Ownership is per
  document; the receipt is printed only on the direct path.

## Lessons Learned

- **A probe that refuses to run in a pipe is an instrument, not an obstacle.**
  "An answer from a pipe would be an answer about a pipe" cost one line and saved
  the whole feature from being built on a harness's colour.
- **Derived artefacts belong in the tree, gated.** A palette re-derived in the
  paint path is a second opinion about the ranking; a committed one with a drift
  gate is a fact with a referee.
- **The risky half does not have to carry the win.** Choosing the card from the
  answer alone takes a light host from 16-of-22 broken to one deliberate
  exception, with no set, no restore and no residue. Splitting 2a from 2b made it
  possible to ship the useful half first and keep the dangerous half optional.
- **A receipt the program cannot produce a failure for should not claim the
  state.** `RESTORE DID NOT MATCH` was removed because `surfacePlan` refuses
  without both raw replies: the give-back cannot be wrong, so a "did not match"
  line would be dead code wearing a state.

## Left open

- **The visual proof is the operator's.** The pty harness proves the bytes and
  their order; whether the page *looks* right with the light card on a white host
  is one launch, and the receipt is what to read if it does not.
- **`latest` still points at an alpha** on `@polyvis/okuda`, and it cannot be
  removed: `dist-tag rm latest` answers `400` (measured 2027-01-01). It is moved
  by the first stable publish, so until then the README spells `@alpha` at the
  install line. The trusted publishers are the remaining item; they want a version
  bump and a tag, because the config expires two days after it is made.
- **The epic's remaining item is the org's bus factor** (the second-member task): one member
  recovers no better than a user scope did.
