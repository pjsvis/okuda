---
date: 2026-11-30
kind: discussion — why a single perceptual palette is a marathon across two hosts, and what the industry's unit has to do with it
lineage: the operator's question after the release gate went green — *"we have two setups, herdr and rex, and yet we require a marathon to get them aligned; meanwhile the world is revelling in themes, fonts, and shite."* The rant is the brief. Nothing below was measured outside this tree except where a citation says so.
status: recorded — a parked blog candidate, to be reconsidered after Q1 2027
---

# The pair, not the palette

## The claim

The industry standardised **slot names**, not colour relations. `red`, `bright
red`, `background` carry no ground, no colour space and no ordering — so the
thing we actually care about has nowhere in the format to live, and gets
reconstituted outside it, once per host. That reconstitution is the marathon.

## The invoice, in this tree

Five mechanisms, one question. The line counts are the cost of asking it five
different ways.

- **The ranking.** `scripts/contrast.ts` — 1470 lines: which role outranks
  which, and the contrast floor, measured as WCAG's `(Yhi+0.05)/(Ylo+0.05)`
  (`:427-449`).
- **The role left empty by contract.** `src/palette.ts` — `body` ships with no
  colour on purpose (`:17-24`), so prose inherits the glass's ink.
- **Guess the surface.** `scripts/probe-surface.ts` — 551 lines; reads Rex's
  plist and Herdr's `themes/` directory (`:62`, `:281`, `:352`).
- **Own it for the duration.** `src/surface-plan.ts` — `OSC 10`/`OSC 11` query
  and set, and deliberately not `OSC 4`/`12`/`110`/`111` (`:81-87`).
- **Pin it into each host's file.** `scripts/herdr-theme.ts` at 162 lines and
  `scripts/rex-theme.ts` at **489** — for three keys, one of them base64 inside
  a plist.

◆ Three mechanisms, one question — because no layer in the stack would accept
the answer once.

## How it got here

Four structural reasons, none of them anyone's fault, and all of them still
operating.

- **The unit is a slot name, not a colour.** A theme is eighteen strings and a
  hope: no ground, no space, no role order. Our claim is a *relation* — this ink
  on that ground clears the floor, and the roles stand in this order — and a
  relation has no field in the format.
- **Themes are decoration; a palette is a contract.** A vendor ships forty
  presets in an afternoon and no user can falsify one, because a theme is judged
  in a screenshot and screenshots carry no metric. A palette can be *wrong*, and
  says so, and costs a support ticket. The market rewards what cannot fail.
- **Colour is decided at the wrong layer.** The emulator owns the ground, the
  program emits a slot index, and neither knows the final pair. Every
  participant is confident; none can be right. The config file is the only place
  where both ends are known at once — which is why our ink is pushed into it.
- **The channel is a courtesy, not a contract.** `OSC 10`/`OSC 11` can ask and
  set the pair, but a multiplexer may answer with **its own** colour, and from
  inside the process a truthful host and a lying proxy are indistinguishable
  (`scripts/probe-osc.ts:20-30`, the wrong-answer class). In a medium where
  every node may impersonate its children, a perceptual contract cannot be
  asked for. It has to be written down.

## The type problem, which is worse than it looks

The metric the industry is drifting toward does not measure colours. **APCA's
`Lc` is a function of font size and weight**, so contrast is a property of a
colour pair *set in type* — and the type belongs to the host, not to us.

So "a single perceptual palette" is under-specified by construction: the
requirement is perceptual *and* typographically parameterised, which is the one
thing no theme format can hold. This is the deepest reason the marathon survives
any amount of tooling.

## Where it goes

Predictions, marked as predictions. The evidence for them is two hosts and three
file formats, so treat the shape as a reading and the dates as nothing at all.

- **Converges at the edges.** Design tokens and OKLCH in authoring tools; a
  two-value handshake on the platform (`light-dark()`, `color-scheme`); dynamic
  colour queries in the terminals that bother.
- **Fragments in the middle.** A new host per year with a private config schema,
  because shipping a schema is cheap and exposing a measured surface is not. The
  tax is one adapter per host, for as long as hosts are the unit.
- **The standard, if one settles, is the pair.** Ground and ink negotiated as
  the facts; the sixteen slots left to taste. It is also the only version of the
  claim that is checkable.
- **Does it get better?** Capability, yes; cost, no — the cost moves. It never
  reaches zero while hosts outnumber protocols. What *can* go to zero is the
  re-derivation, and that is the part we control.

## What we control

Three moves. The first is the whole of the practical answer; the other two are
how it stays true.

1. **One derivation, many mouths.** The ranking lives in `contrast.ts` and the
   pairs in `PAIRS`; each host should be a thin adapter — three keys in, one
   file out, one read-back — not a second brain. 489 lines to write three keys
   is the outlier to shrink, not the pattern to copy.
2. **Prefer the runtime channel where it exists**, with the config file as the
   fallback, and own nothing that cannot be read back (`probe-osc.ts`'s rule: a
   wrong answer is worse than silence).
3. **Make the claim falsifiable and daily.** The surface gate exists
   (`ADR-GATE-TWO-RENDERS-085`); what is missing is that nobody runs it on a
   Tuesday. A pair checked only at release is a palette you *believe*.
4. **Compare with receipts, not with eyes.** Two panes are not a comparison
   until they report the same facts:

   ```sh
   OKUDA_FRAME_LOG=/tmp/okuda-frames gloam doc.md   # in each pane
   just frames                                      # no arguments
   ```

   The directory collects one file per run, named for the host that produced it,
   and the reader takes the newest trace from each host — so the second command
   needs nothing typed at all. The `card` line names the palette and both ratios,
   and a disagreement in card or geometry is printed before any judgement about
   looks. **When the geometry agrees and the look still differs, the cause is
   outside the process**: the host's padding, its opacity, its contrast floor, its
   font, its **text composition** (how a renderer blends antialiased glyphs into
   the background — kitty's `text_composition_strategy` is the switch, and it is
   why the same 24-bit bytes can read *brighter* in one terminal than another).
   Every one of this tree's "the host looks different" observations in two days
   resolved that way — a `window-padding-y` of 18, a contrast floor, a brighter
   text blend, and an agent session that was itself running inside a pane host.
   **"Brighter" is not "a different palette"**: bytes can be identical and the
   pixels differ, and no instrument here can see the second without a screenshot.

   **A side-by-side carries only the questions its font sizes allow.** At
   different sizes the comparison stays sound for *categorical* judgements —
   does the glyph vanish, does the pad show, does the cell paint — because a
   12-point mark and a 16-point mark answer yes or no identically. It stays sound
   for *geometric* judgements once both panes report the same `cols`×`rows`
   (resize until the frame trace agrees: controlled, not removed). It is not
   sound for *perceptual* ones at all — two sizes are two contrast regimes, and
   the metric that governs them takes size and weight as inputs. That last class
   is where measurement replaces the eyeball, and it is the class this document
   is about.

   When the question is about *pixels* rather than
   defaults, `just paint-probe` draws known cells and asks the person looking,
   because no terminal answers a query about what it drew. The defaults probe
   (`just probe-osc`) and the paint probe are different instruments for the same
   reason: a host can answer `OSC 11` in a millisecond and still drop a cell's
   background.

## What this is not

- **Not a proposal to standardise anything.** No brief, no ADR, no gate. It is a
  map of a boundary, and the boundary's exact location is contested by the
  section above.
- **Not measured outside this tree.** "The industry" is inferred from two hosts,
  three config formats and one probe. The parts that would change the reading —
  a terminal that answers `OSC 11` truthfully under a multiplexer, or an emulator
  that exposes type metrics alongside colour — are unknown here and named as
  unknown.
- ⸮ **A parked blog candidate.** The argument is written for ourselves first.
  The queue holds the date (2027-03-31) to look again and decide whether it has
  developed enough to be worth posting; until then the honest status is *not
  yet*.
