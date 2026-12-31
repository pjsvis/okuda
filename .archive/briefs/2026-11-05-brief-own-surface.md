---
type: Brief
callsign: BRF-OWN-SURFACE
---

# Brief: Own the glass for the session — the pair taken at entry and given back at exit

**Date:** 2026-11-05
**Status:** Done — phases 2a, 2b and 3 landed 2026-12-30; debrief `DBF-OWN-SURFACE`

---

## Context

`ADR-GLASS-INK-073` refused `OSC 10`/`OSC 11` on the ground that it makes a pure
renderer stateful: a mutation of the glass's defaults with no restore, whose
residue (`SIGKILL`) outlives the process. That argument was written about **the
renderer** — `okuda <file>` to stdout, into a pipe, into scrollback — and there it
holds: there is no instantiation to bound.

**Gloam is the case the table did not consider, because Gloam is not a renderer
emitting to a surface; it is a program that has taken the surface.** It already
owns alt-screen, raw mode, the cursor, `SIGINT`/`SIGTERM`, `SIGWINCH` and a
documented exit order (`src/tui.ts:6-11`, `:742-743`, `:1465`, `:1527-1530`).
Adding the foreground/background defaults to that claim is the same act applied to
a different resource, not a new class of act.

Two observations from the session that produced this brief make the case stronger
than the record allowed for:

- **It dissolves the coverage objection rather than answering it.** A background
  cannot be painted from a stream of runs — `src/ansi.ts:206-210` paints only the
  line's own bytes, blank fence lines emit nothing, and the region below the last
  line stays the host's. That is an objection to painting *cells*. `OSC 11` does
  not paint cells; **it changes the paper**, so every unpainted cell is already our
  ground.
- **It dissolves the scrollback objection.** An alt-screen session writes no rows
  into the shell's log, so there is nothing durable to be wrong later.

What survives is narrow and mechanical, and this brief exists to measure it rather
than argue it.

## Warrant

**The probe decides, and the brief is rejected — not parked — if it says no.**
`scripts/probe-osc.ts` must print `OWNED-ABLE` on **both** hosts (the Mac's own
terminal, and the Omarchy box's Ghostty under its pane host) before any of the work
plan below is authorised. The two failure modes are the reason:

| probe says | meaning | consequence |
|---|---|---|
| `OWNED-ABLE` | the pair is read, the set takes, the restore returns the host's own value | proceed |
| `NO REPLY` | no read → **no give-back** → ownership is a leak | reject this brief |
| `set had NO EFFECT` | the host answers queries and ignores sets | reject; the pin remains the only mechanism |
| answered but `RESTORE DID NOT MATCH` | we cannot give it back | reject |

**A give-back we cannot perform is not ownership.** That sentence is the whole
safety model, and the probe is written to enforce it: it refuses to set without a
successful read, and refuses under a multiplexer unless forced.

## Evidence

- **The pin is not deliverable; an instantiation-owned pair is.** `npm i -g` cannot
  ship a per-host override, and `BRF-PAIR-DELIVERED`'s mechanism needs a human to
  install it and a re-themer to re-apply it. A viewer whose job is to orient a
  stranger on an unconfigured machine gets nothing from the pin.
- **The cost of not owning it is measured.** Unpinned, an Omarchy light theme puts
  **16 of 21** on-ground roles under 3:1 on flexoki-light and **19 of 21** on
  catppuccin-latte, with `state-todo` at **1.15:1** — the alarm lamp at the
  ground's own luminance, while the prose still reads (`ADR-LEGIBILITY-SURFACE-090`).
- **The arithmetic acquires a silent error term the moment the host composites.**
  At `background-opacity = 0.9` over white the reference ground becomes `#383533`
  and the ink ratio falls **10.6 → 7.87**; `muted` drops to 1.59:1 and no gate can
  see it. Owning an *opaque* pair removes the term for the duration.
- **`SIGKILL` residue is a wash.** It leaves the alt screen up and raw mode on,
  exactly as it would leave our pair set, and the remedy is the same: `reset`.

## Objective

Gloam owns the glass's foreground and background for the duration of a session,
using a pair this repo already measures, and gives back **byte-for-byte** the
strings the host supplied — on every exit path that is ours to control.

## Scope

**In:** the Gloam TUI session (`bin/gloam.ts` → `src/launcher.ts` → `src/tui.ts`),
session-scoped ownership, the read-gate, the restore, a way to turn it off.

**Out, deliberately:**

- **The stdout renderer.** `okuda <file>` inherits, as today. There is no
  instantiation to bound and the scrollback objection is real there.
- **Cell-level backgrounds**, including reviving `code-background`. The probe's
  finding is that changing the paper is the correct instrument; painting runs is
  not.
- **Multiplexer passthrough.** Under `$TMUX`, Herdr's pane env or `$STY`, refuse
  and inherit: the blast radius is panes we do not own.
- **`OSC 4` (palette entries), `OSC 12` (cursor), `OSC 110/111` (reset-to-initial).**
  Only the two defaults, so the pair is exactly what the gates measure.
- **A light/dark switch inside the run.** The card is chosen once, from the read,
  at entry.

## Preconditions

1. `just probe-osc --set` run **in a real pane**, once per terminal, reporting
   `OWNED-ABLE`. **One of the two required rows is in (Apple Terminal, 2026-12-29);
the warrant is not yet met** — it asks for both, and a capability tier is the
fallback, not the default. The recipe is the script's own name, so there is one actuator
   and no second spelling of it. `--json` makes a receipt pasteable; the read-only
   run (`just probe-osc`) is the first pass, because it cannot taint a pane.

### The receipts — one row per terminal

A host that fails is **named**, not assumed away. `just probe-osc --json` is the
pasteable form; the read-only run fills `Reply`, `--set` fills `Set` and
`Restore`.

| Terminal | Reply | Set | Restore | Verdict |
| --- | --- | --- | --- | --- |
| Apple Terminal (macOS) | ✓ 1ms / 0ms | ✓ took | ✓ exact | **OWNED-ABLE** |
| Ghostty (Omarchy box, standalone — the receipt's `mux` is null) | ✓ 1ms / 0ms | ✓ took | ✓ exact | **OWNED-ABLE** |
| Zed's terminal | ✓ 1ms / **4.6ms** | ✓ took 5ms | ✓ exact | **OWNED-ABLE** |
| tmux, either host | refused by design | — | — | inherit |
| Apple Terminal, **light** (`#ffffff` / `#3a4851`) | ✓ 1ms / 0ms | ✓ took | ✓ exact | **OWNED-ABLE** |

**Measured 2026-12-29 on all three**, ground / ink as each host reported it:
Apple Terminal `#212734` / `#e6e6e6` (`xterm-256color`, 120×30); Ghostty
`#221f1c` / `#d6cfc4` (`xterm-ghostty`, 129×30) — our own reference pair,
already pinned; Zed `#32302f` / `#ebdbb2` (`xterm-256color`, 84×17). Every set
took and every restore returned the host's own string. Full receipts:
`docs/new/2026-12-29-probe-results.md`. **The warrant is met**, and the
worst read is 4.6ms — Zed, whose terminal answers through the app — so the
session's timeout can be 50ms and still hold a tenfold margin.

◆ **The prior was wrong, and that is worth recording because it had a number.**
This brief expected `NO REPLY` from Apple Terminal — "the member of the family
least likely to answer" — and wrote that expectation down before the row was
run. It answered in a millisecond and gave the pair back to the byte. A prior
about a family is worth exactly what its worst member measures — and the two
rows after it were then measured on their own, not inferred from it. Three
answers do not make a law either: they make a reachable set of three, and
everything outside it — mosh, `screen`, Windows Terminal, a host that proxies
silently — is still unknown here.

**What the receipt proves, and what it does not.** `restored exactly` proves the
host's own value survives a round trip — which is the whole safety model, and
the thing that rules out the leak. It does **not** prove the pixels changed: the
`set took` check re-reads the value, and a proxy that answers queries and
honours sets would pass it too. The visual proof arrives free the first time
Gloam owns the glass, and that is the Phase 2 test, not the probe's.

◆ **And the three receipts prove capability, not value — every ground they
measured is dark.** Ours is a dark-ground palette, so on all three the ranking
survives: against `#221f1c`, `#212734` and `#32302f`, exactly one role falls
under 3:1 — `muted` at 2.14, 1.95 and 1.71 — and `muted` is the far register on
purpose. (`badge-fg`'s 1.28 is a ratio against the wrong ground: it paints on
`badge-bg`.) The prose ink itself reads 10.60, 9.67 and 8.49.

The catastrophic case in this brief is a **light** ground — 16 of 21 roles under
3:1, `state-todo` at 1.15:1 on flexoki-light — and the fourth receipt answered
it: Apple Terminal in Light Mode, `#ffffff` ground with `#3a4851` ink, 204×58,
`OWNED-ABLE`, set took and restored exactly.

**Measured against that white, with both cards this repo already holds:**

| Card on `#ffffff` | roles under 3:1 | worst row |
| --- | --- | --- |
| the dark card (`src/palettes/okuda.json`) | **16 of 22** | `state-todo` **1.30**, `code-text` 1.46, `link` 1.57 |
| the derived light card (`scripts/lightcard.ts`) | **1 of 22** | `muted` 2.20 — the far register, by design |
| the light card on its own paper (`#fffcf0`) | 1 of 22 | `muted` 2.14 |

◆ **So the fix has two halves, and the risky one is not needed for the win.**
Choosing the card from the read alone takes a light host from 16-of-22 broken to
one deliberate exception — read-only, no set, no restore, no residue, and no
multiplexer refusal to argue about. *Owning* the ground then buys the exact
paper (`#fffcf0` instead of the host's `#ffffff`) and removes the compositing
error term; it does not buy the legibility, which the card choice already
bought.
2. A pty-free test seam, in the shape `tests/tui.test.ts` already uses: the
   lifecycle is a **pure function returning an ordered byte list**, and the loop
   writes it. `syncWrap` and `decodeKey` are the precedent — no spawn, no pty.

## Work Plan

**Phase 1 — the lifecycle, as bytes.** A module exporting
`surfacePlan(host, pair) → { enter: string[]; leave: string[] }` and
`surfaceCommand(host, pair) → "own" | "inherit"` (the fail-closed decision, pure:
a host record in, a verdict out). Tests assert: the enter order (read → trust →
set fg → set bg), the leave order (**restore fg/bg first, then `1049l`**, so the
main screen never shows a frame of our ground), the refusal cases (no read, a
multiplexer marker, no tty), and that `surfacePlan` emits nothing at all when the
verdict is `inherit`.

**Phase 2a — the read, and the card it chooses.** ✓ **Landed 2026-12-30.**

A pure chooser — `src/card.ts:cardFor(ground)` — with the measurement as the
rule: each card's own ink against the reported ground, the higher ratio winning,
so there is no brightness threshold to defend and `src/pair.ts` stays the one place
a pair becomes a number. The ask is `src/surface-read.ts:askPair`, ports injected
and clock-free, and the derivation itself is committed as
`src/palettes/okuda-light.json` and gated (`just lightcard --gate` fails when the
file drifts from `deriveLightCard`) — derived in the script, printed in the
tree, never re-derived in the paint path.

**Read-only**: no set, no restore, no residue, nothing to give back. Wired at
entry in `src/tui.ts` between raw mode and the key loop, overridden by an
explicit `--palette` or a principal's own table (`isShippedPalette` — a
*declaration* stands; the shipped default does not), and switched off entirely by
`OKUDA_SURFACE_INHERIT`.

The three smoke runs through a pty, with the reply supplied by the harness:

| stdio says | trace |
|---|---|
| `rgb:ffff/ffff/ffff` (Apple light) | `card light — on #ffffff: dark ink 1.55:1 vs light ink 10.89:1` |
| `rgb:2222/1f1f/1c1c` (ours) | `card dark — on #221f1c: dark ink 10.60:1 vs light ink 1.50:1` |
| silence | `card unasked — no reply, the shipped card` |

◆ **Two bugs the smoke runs found, both about who owns the bytes.** The reply and
a keystroke arrive in the same read, so the ask must say where its sequence ended
(`parseOscReply` now returns `end`) and hand the tail back on **every** path — the
silent one included. Without it the first run ate the `q` and the second hung on
silence: a reader that swallows a keystroke is a hung session, not a slow one.

**Phase 2b — the session owns the ground.** ✓ **Landed 2026-12-30.** The pair
is taken from `surfacePlan` right after the ask and given back in the drain,
before `EXIT_ALT`; the receipt prints on the main screen after it. Verified
through a pty by watching the byte stream: fg at 1914, bg at 1939, `?1049l` at
1978 — both restores before the screen is left — with
`glass owned #fffcf0/#3e3d37 · restored` after it, and **no pair byte at all**
under `--no-own-surface`. The multiplexer refusal was exercised live: this very
session runs inside Herdr, so the plan returned `inherit` until the pane
variables were cleared for the harness.

**One correction to the scope below.** The pair is owned per **document**, not
per *session*: `src/launcher.ts` re-enters the alt screen per round, and the
picker between rounds belongs to the host — a pair held across the loop would
recolour fzf's ground, which is the one surface in this session we do not own.
So the launcher passes `receipt: false` (a receipt per pick is a wall) and the
non-recital of the pair is the same instantiation boundary the alt screen uses.

`src/tui.ts` enters the pair
immediately after the alt screen and leaves it in the documented exit order
before `EXIT_ALT`; the launcher owns the session boundary and does **not**
re-own per document (`src/launcher.ts:36-44` toggles the alt screen per
document — the pair is not a document resource). Signals covered by the existing
handler path; the `finally` in the probe is the pattern. This half carries the
residue and the multiplexer refusal, and it is separable on purpose: if it is
ever abandoned, 2a already stands on its own.

◆ **`src/frame.ts:170` is the parameterisation this needs and does not have a
caller for yet:** `resolveFrame(glass, ink)` takes the pair as arguments, so the
chooser decides *which* glass and ink, and the frame does the rest. No second
derivation, no per-host table.

**Phase 3 — the switch, the receipt, the amendment.** `--no-own-surface` (and an
env opt-out) for a principal whose terminal already holds the pair; one line on the
debug channel when the verdict is `inherit` and why; **the closing receipt** (below);
`ADR-GLASS-INK-073` amended —
**the refusal is lifted for Gloam's instantiation and stands for the stdout
renderer** — with the probe's receipt as the price of admission; `just probe-osc`
recipe; a debrief.

### The closing receipt, and the pastable correction

One line, on the **main screen**, after the alt screen is left — so it lands in
scrollback where the eye already is and survives the session that printed it.
Three cases, and the line says which:

| Case | Line |
|---|---|
| owned, given back | `glass owned #221f1c/#d6cfc4 · restored` |
| inherited (no reply, multiplexer, `--no-own-surface`) | nothing on the main screen; `glass inherited` on the debug channel only, as now |

◆ **The `RESTORE DID NOT MATCH` case was removed, because the construction makes
it unreachable.** `surfacePlan` refuses without **both** raw replies
(`surfaceRefusal`), so the give-back is always the host's own string; a host that
ignored a set never moved, and a host that moved can be given back. A read-back on
the exit path would buy a second stall at the exact moment a reader is waiting for
a prompt, for a case four receipts already excluded. The paste line stays in the
brief as the *operator's* remedy for a hung session; the program does not print a
state it cannot reach.

The correction is two sequences, and the whole point is that they are the *undo*
of an act we deliberately did not take: the plan sets `OSC 10`/`OSC 11` and
nothing else, so the receipt hands back `OSC 110`/`OSC 111` — reset-to-initial for
the same two resources — rather than pretending the palette or the cursor moved.

```sh
printf '\x1b]110\x1b\\'     # foreground back to the host's default
printf '\x1b]111\x1b\\'     # background back to the host's default
```

◆ **The remedy is available exactly where it is needed.** A correction is only
ever printed when the query *answered* — no reply means nothing was set — and the
family that answers `OSC 10;?` is the family that honours `OSC 110`/`111`. That is
an expectation, not a measurement, and the receipt is how it gets tested: if the
pasted pair does nothing visible, `reset` (a full RIS) remains the blunt fallback
and the receipt should say so in one more word. A terminal that ignores the
correction it was handed is a `NO REPLY` host wearing a reply's clothes, and the
brief's warrant already treats that class as a rejection rather than a risk.

## Acceptance Criteria

1. `gates.sh` green, including a new `surface` gate running the Phase 1 pure tests.
2. `surfacePlan` emits **no byte** when the verdict is `inherit` — asserted, not
   assumed. A fail-closed path that emits a read is still a state change.
3. The exit order is exactly: restore fg → restore bg → `EXIT_ALT`. A test pins the
   sequence, because the FOUT fix is one level down and this is the same bug.
4. The pair restored is the **string** the host sent (`rgb:…`), not a re-serialised
   hex; a test covers the `rgb:` and `#rrggbb` spellings.
5. `--no-own-surface` produces a byte stream identical to today's, asserted by
   rendering the same document in both modes.
6. On a host that answers nothing, the session is indistinguishable from today's
   except for one debug line — no set, no restore, no residue.
7. The ADR amendment names the probe and the hosts it passed on, and a host that
   fails it is named, not assumed away.
8. The closing receipt is printed on the main screen in both owned cases, carries
   the exact bytes to paste when the restore did not match, and says nothing at all
   on the inherited path except the existing debug line.

## Notes

- **The read is the seam, and its cost is real**: it is async, it needs a timeout
  (150ms is the probe's default; the session should be tighter and is worth
  measuring), and it can be answered by the wrong party. That is why the probe's
  multiplexer test is a *declared limit* rather than a fact: a host that proxies
  silently reads as a plain terminal.
- **Do not pick the pair from the read out of politeness.** The read tells us what
  the host had; the *card* is chosen from `referencePair()` or the derived light
  card (`scripts/lightcard.ts`), because those are the pairs the gates measure.
  Using the host's own pair would be inheriting with extra steps.
- **What this does not fix:** the minutes in a cooking packet. Owning the ground
  makes the page's arithmetic true; it says nothing about which tokens carry the
  decision.

## Related

- `decisions/073-the-glass-owns-its-ink.md` — the refusal this brief asks to scope
- `decisions/090-the-legibility-surface.md` — the three instruments, and the pair
- `briefs/2026-11-03-brief-pair-delivered.md` — the pin, which remains for every
  path that has no instantiation
- `scripts/probe-osc.ts` — the warrant's instrument
- `src/tui.ts` — the exit order this adds a line to
