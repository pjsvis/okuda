# DEPENDENCIES — okuda

External tools this silo depends on. Brief preconditions verify against
this file — an entry with a verified date is a claim we have checked, not
an assumption.

**Two machines are in the fleet, so a version cell names its platform** — an
unqualified version was a claim about both boxes that nobody had made
(`just` 1.53 vs 1.59, `td` 0.61 vs 0.46: same silo, different tools).

**`Verified` is a date; `Proven by` is the instrument that can fail.** A row
with a date and no prover is a tool nobody exercised — which is how
`mermaid-to-md` read *verified on Linux* for a month while the pipe that
consumes it produced nothing (`DBF-OMARCHY-TOOLCHAIN`). An empty prover cell
is a finding, not a gap in the table.

| Tool | Version | Purpose | Verified | Proven by |
|------|---------|---------|----------|-----------|
| `bun` | 1.4.0 (macOS) · 1.4.3 (Linux) | Runtime & renderer | 2026-10-22 | `bun test` (the whole suite) |
| `just` | 1.53.0 (macOS) · 1.59.0 (Linux) | Task runner | 2026-10-22 | `facade-lint.sh` invariant 0 names its absence |
| `codesign` | system (macOS 27.0) | Build — re-signs the compiled Mach-O (an ELF has no signature) | 2026-10-22 | `signature-check.sh` Mach-O branch — **ran on a Mac 2026-10-17**: `just build` re-signed ad-hoc, `codesign -vvv` reports *valid on disk* + *satisfies its Designated Requirement*, `codesign --verify --strict` exits 0 |
| `rcodesign` | 0.29.0 (optional) | Build — the Linux-side signer for a cross-built Mach-O | 2026-10-22 | `sign-binary.sh` Mach-O branch (hand-measured 2026-10-22) |
| `git` | 2.54.0 (macOS) · 2.56.0 (Linux) | Version control; launcher runtime (ADR-048 — the root climb) | 2026-10-22 | `ref-census.ts`, `fresh.sh` |
| `td` | 0.61.0 (macOS) · 0.46.0 (Linux) | Task management | 2026-10-22 | `td-id-lint.ts` (an absent database is loud) |
| `mermaid-to-md` | 0.1.0* (wrapper 51f5225) | Mermaid → ASCII | 2026-10-22 | `tests/table-diagram.test.ts` — the pipe smoke |
| `diagram-describe` | — | Mermaid → prose via local LLM (BRF-DIAGRAM-DESCRIBE) | 2026-10-03 | — (the absent case is injected; no live proof) |
| `chroma` | 2.27.0 (exact pin) | Code-fence colour — 16-colour class codes (BRF-FENCE-COLOUR) | 2026-10-22 | `tests/fence-colour.test.ts` (pin + bytes), `colour-smoke.sh` |
| `Google Chrome` | 153.0.8010.53 | The paper rung — headless `--print-to-pdf` (`just pdf`) | 2026-10-09 | `just pdf` |
| `fzf` | 0.73.1 (macOS) · 0.74.5 (Linux) | Fuzzy picker — runtime dep of the `gloam` launcher (both modes) | 2026-10-22 | `search-smoke.sh`; `release.yml` installs it on the runner |
| `rg` | 15.1.0 (macOS) · 15.2.0 (Linux) | Source for both `gloam` picker modes — file list, body shortlist, registry prefilter | 2026-10-22 | `search-smoke.sh`; `release.yml` installs it on the runner |
| `pandoc` | 3.11 (macOS) · apt (runner) | Stage 1 of the cahier maths ladder — `scripts/cahier-math.ts:33` shells to it; absent, the ladder degrades to the glyph table | 2026-11-30 | `release.yml` installs it; `tests/cahier-math.test.ts` "a fraction becomes real MathML" asserts stage 1's answer — **this row was absent when the release gate first ran and 6 maths tests failed for want of the tool it never named** |
| `fd` | 10.4.2 | ~~File finder — preferred by `gloam`~~ RETIRED from the launcher path (BRF-CONTENT-SHORTLIST) | 2026-08-27 | — (retired) |
| `kitty` | 0.51.1 | The test host this tree had never run in — **`xterm-kitty`, `OWNED-ABLE`**: `OSC 11;?` 8 ms, `OSC 10;?` **50 ms** (the slowest yet), set took in 1 ms and restored exactly | 2026-12-30 | `just probe-osc --set` in the pane, plus the operator's read in the failing window. Two facts carried: 1007 (alternate scroll) is **not** a mode kitty knows — it logged one `Unsupported screen mode: 1007 (private)` per transition until `altScroll()` stopped writing it there; and `TERM_PROGRAM` is **inherited**, not set by kitty — a kitty launched from a Herdr pane reports `herdr` while `TERM` says `xterm-kitty`, which made the multiplexer gate refuse a terminal that had offered its own glass. `KITTY_WINDOW_ID` is the identity that settles it (`multiplexer()`). **Qualified for LTR only — kitty does not support bidirectional text**: RTL words render in visual order and a selection of RTL text returns the characters that would be there LTR, per its own config. Our corpus is English, so this is a named scope boundary rather than a blocker. Two corrections from the operator's side-by-side with Ghostty: the pair **does** take (comments and prose are our roles), and what read as "code files don't take the palette" was **brightness** — same bytes, different text composition (`text_composition_strategy`, `kitty.conf:197`, commented out to the platform default). Brighter is a renderer property, not a palette |
| `Rex` (terminal app) | 1.0.2 · Rex Server 1.0.0-preview.1 (1.0.1 included) | The host Gloam runs in on macOS. Paints 24-bit, 256 and 16 backgrounds and does not composite. **With `Improve text contrast` active it rewrites the text colour, so a glyph drawn in its own background colour becomes visible** — a contrast floor, not a paint limit. `Improve text contrast` is gated: it cannot be changed until `Force theme palette for text` is (the dependent control is listed first and disabled) | 2026-12-30 | `just paint-probe` in the pane: `glyph-vanish` NO with all three depths and `composite` ok. Then the operator's own control: `Force theme palette for text` OFF → restart Gloam → the badge is blue on blue again. **Closed source, and shelved rather than reported** (2026-12-30): the workaround is a setting, so the record is this row. Re-verify with `just paint-probe` after a Rex major — a fixed host is a fact with a version, not a fact forever |
| `npm` | 11.19.1 (macOS) · 11.x on the runner (Node 24) | The publish path — `npm publish`, `npm view` (`PLY-PUBLISHING`) | 2027-01-01 | `release.yml` asserts the 11.5.1 floor **and exits 1 below it** — the assertion has now run: tag `v0.1.0-alpha.2` published `@polyvis/okuda@0.1.0-alpha.2` from CI under OIDC, `_npmUser: "GitHub Actions"`, with an attestation at `/-/npm/v1/attestations/@polyvis%2fokuda@0.1.0-alpha.2`. No token existed anywhere |

\* Self-reports as `mermaid-tui 0.1.0`, lives at `~/.local/bin/` — binary
name and package name differ. The origin doc's `spacex-mermaid` is stale;
`mermaid-to-md` is the real dependency.

### `mermaid-to-md` platforms (verified 2026-10-22, macOS + Linux x64)

- **Both platforms**: wrapper symlinked (the upstream repo's
  `scripts/mermaid-to-md.sh`) + the compiled `mermaid-tui` binary copied to
  `~/.local/bin/`. The symlink is live, so **the clone is part of the
  dependency** — it may not be deleted, and `git pull` in it updates the
  installed wrapper. Linux clone: `~/dev/github/mermaid-to-md`.
- **Linux (Omarchy/Arch)**, verified end-to-end 2026-10-22: `git pull`,
  `cargo build --release` (2.5 s warm), `cp target/release/mermaid-tui
  ~/.local/bin/`, `ln -sfn <clone>/scripts/mermaid-to-md.sh
  ~/.local/bin/mermaid-to-md`. **No GitHub release assets exist** —
  `install.sh` and the npm path are unexercised escape hatches.
- **The binary must be copied, not linked.** The wrapper resolves
  `../target/release/mermaid-tui` relative to its own (symlink) path, which
  does not exist off the build tree, then falls back to `command -v
  mermaid-tui` — the PATH fallback is what actually finds it. A symlink to
  the build-tree binary works until the tree is cleaned.
- **The wrapper must never reopen `/dev/stdout`** (upstream `51f5225`,
  2026-10-22). Bake mode redirected to `${outfile:-/dev/stdout}`, which is
  a fresh `open()` of `/proc/self/fd/1`; a caller that opened the pipe
  itself gets ENXIO there, so the render vanished and the caller saw exit 1
  with empty stdout. Measured: the same bytes succeed through a bash
  pipeline and fail under `Bun.spawn` — which is how okuda pipes every
  fence, so **every diagram in okuda rendered to nothing on a wrapper older
  than 51f5225**. If a future wrapper bump reintroduces a `/dev/stdout`
  redirect, this is the symptom: art missing, one bash error on stderr, no
  okuda error at all (the swallow at `src/render.ts`).
- The symptom of a missing *binary* on a fresh machine is opaque failures in
  `tests/table-diagram.test.ts`; the precondition test there smokes the pipe
  (spawns the wrapper, demands art) and names the dependency before the
  diagram tests run — wrapper-resolvable-but-broken is caught too, not just
  wrapper-absent.

### `mermaid-to-md` known limits (verified 2026-08-28)

- **`stateDiagram` and `stateDiagram-v2`** both render — flat state
  boxes, `[*]` as a filled `●`, transition labels as `▼<label>`, terminal
  states. The `-v2` syntax is accepted and produces the same output as
  legacy.
- **Composite (nested) states are flattened.** `state X { [*] --> A; A --> B }`
  parses without error, but `X`, `A`, `B` render as **peer nodes**, not as
  a containing box around its children. The containment is silently lost.
  If a diagram's *containment is the point* (a composite state with
  internal transitions), author it as a `flowchart` with `subgraph`
  boxes, which the renderer *does* draw as containers — its native shape.
  Don't ask the state grammar for nesting it flattens; ask the flowchart
  grammar, which draws what it parses.
- **What it draws is a closed set of five families** — `flowchart`/`graph`,
  `stateDiagram`, `classDiagram`, `erDiagram`, `sequenceDiagram`
  (`src/mermaid.rs` dispatch chain). Everything else is a **declared
  exclusion**, not a gap we are closing: `gantt`, `pie`, `journey`, `mindmap`,
  `gitGraph`, `timeline`, `quadrantChart`, `sankey-beta`, `xychart-beta`,
  `block-beta`, `packet-beta`, `requirementDiagram`, `C4Context`,
  `architecture-beta`, `kanban`, `treemap` all return the source in a box.
  The list lives here and in `playbooks/mermaid-diagrams-playbook.md` and
  **nowhere in code**: okuda keeps no type whitelist, because a second copy
  of the engine's dispatch chain is a store that drifts (*derived, not
  specified*; `ADR-PANE-NOT-CANVAS-069`).
- **Width guard.** The engine's canvas is taken from `-w`, else `$COLUMNS`,
  else 80 (`src/main.rs:67-70`). The wrapper passes no `-w`, so **okuda sets
  `COLUMNS` to a fixed `LAYOUT_CANVAS` (2048)** — derived from `MAX_NODES`
  (128 nodes × ~15 columns; a 127-node chain lays out at 1929), and never
  the pane (`ADR-PANE-NOT-CANVAS-069`). Given a canvas the engine **never
  overruns it**: a layout whose canvas exceeds it returns `Oversize::Width`
  (`src/mermaid.rs:1903`, `:3385`) and `render()` maps that to
  `fallback(…, too_wide = true)` (`:132-137`), which emits the source in a
  bordered box plus *"This diagram is too wide to display here — open the
  image to view it in full."* The generous canvas also stops the fallback
  box from **wrapping**: it re-flows its source only when the canvas is
  narrower than the content (a 272-column source: 29 lines at canvas 64, 25
  at natural width), which is why no special case is needed for listings.
- **The refusal is not flagged on the pipe.** `mermaid-to-md` flattens
  `too_wide` into the text fence, so okuda detects it from the shape of the
  output — the `╭ mermaid: ` box title (never present in art) plus the
  `too wide` hint, matched two words short because the hint itself is
  wrapped to the canvas at narrow widths. **The box is then discarded**: it
  is the engine's presentation, not okuda's, and okuda already holds the
  source it piped in. The fence is rendered as a code listing with the
  reason above it, so the dependency's framing never reaches the reader.
  Coupling to the hint string is the cost of a wrapper with no structured
  exit; if the wrapper ever grows one, this is what changes.
- **`Oversize::Cells` is indistinguishable from an unsupported type**
  (`src/mermaid.rs:133-136`: both emit `fallback(…, too_wide = false)`). A
  diagram too *large* therefore reads as *"this family is not drawn"*.
  Upstream's gap, not okuda's; no receipt here can tell them apart.
- **Over-cap content is dropped silently.** Past `MAX_NODES` (128) and
  `MAX_EDGES` (512) the parser discards the excess and sets an `over_cap`
  flag it never surfaces, so an over-cap diagram renders as a *truncated*
  diagram that looks whole — the one failure mode with no receipt anywhere.
  Measured: a 129-node chain collapses to 29 columns of art. `BRF-MERMAID-HARD`
  owns the diagnostics; okuda cannot see it.

The pair (`rg`, `fzf`) serves the `gloam` launcher (see
`src/launcher.ts`, ADR-016; BRF-CONTENT-SHORTLIST). `gloam` (no arg)
seeds fzf from `rg --files --type md`; `gloam -g <query>` seeds it with
the ranked merge — registry field hits, body hits (`rg -l -F`),
filename remainder. Both `rg` and `fzf` are runtime deps of that mode
(clean error + exit 1 if missing); the `okuda <file>` reader does not
require either. `fd` and the in-process walk fallback retired
2026-09-04 — rg respects `.gitignore` uniformly, so the
include/exclude question is a `.gitignore` decision, not a codepath
accident.

## The paper rung — Chrome as a printer, not a renderer (verified 2026-10-09)

`just pdf <file>` renders the streaming canvas to a colour PDF. The chain is
`okuda --no-references | ansi→HTML | Chrome --headless --print-to-pdf`, and it
sits **outside** okuda: the binary neither knows nor cares that a page exists.

The dependency is declared because the recipe is: **Chrome is used as a
printer, not as a renderer.** okuda decides the layout — width, wrapping,
colours, elision — and the HTML is a single `pre` with `white-space: pre`, so
the browser cuts pages and changes nothing else. No reflow, no re-typesetting.

Alternatives measured the same day, and why they are not used:

- **pandoc → PDF is impossible here.** No LaTeX engine is installed
  (`pdflatex`, `xelatex`, `lualatex`, `tectonic` all absent), so pandoc cannot
  emit a PDF on this machine. It is also the wrong shape: a re-typeset document
  is a *different arrangement*, and the arrangement is the content
  (`docs/2026-09-14-derrida-and-the-decomposed-pdf.md`).
- **`cupsfilter` cannot do it**: `cupsfilter -m application/pdf file.html` exits
  1 with *"No filter to convert from text/html to application/pdf"*. There is no
  zero-dependency system route.
- **`wkhtmltopdf`, `weasyprint`, `typst`, `aha`, `ansi2html`** are all absent.
  The ANSI→HTML step is therefore part of the recipe rather than an installed
  tool; it is ~40 lines in `scripts/paper.ts`.

Requirement: **the compiled `okuda` must be fresh** (`just build`). The script
falls back to `bun run src/cli.ts` and says so, because a stale binary would
silently print an old render — the paper rung's own version of the stale-icon
problem.

## Runtime dependency note

The compiled okuda binary has zero external npm runtime dependencies;
`mermaid-to-md` is its one runtime dependency — invoked per `mermaid`
fence via `Bun.spawn`, never parsed in-process. `diagram-describe` is
an optional runtime dependency — invoked per `mermaid describe` fence
(BRF-DIAGRAM-DESCRIBE); absent → graceful degradation to the ASCII path.
The gloam launcher adds three more, all spawned, never parsed in-process: `rg` and `fzf` (the
search surfaces) and `git` (ADR-048 — the silo root is the git toplevel,
resolved once per process and cached; absent git, the cwd stands).

## Development dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `bun-types` | ^1.3.11 | TypeScript definitions (dev-only) |

Note: `bun-types` 1.3.11+ documents `listItem` metadata (index/depth/ordered)
that the **runtime** on bun 1.3.8 did not deliver. The render engine does
not rely on that metadata — see `decisions/005-render-engine-string-protocols.md`.
Bun was bumped 1.3.8 → 1.4.0 on 2026-08-27; the `listItem` metadata gap was
not re-checked (the renderer doesn't depend on it), but the bump did surface
a separate runtime defect — see the Bun `--compile` note below.

## The publish path's tool — npm (verified 2026-11-25)

npm is the release path's dependency, not the build's or the runtime's: nothing
here needs it to compile, test, or render. Its floor is **11.5.1**, because
below that OIDC trusted publishing is unavailable and the publish fails as
`ENEEDAUTH`, which reads like a permissions problem and is not one — so the
workflow asserts the version rather than letting the message mislead.

◆ **From npm v12, an install script in a published package silently does not
run.** v12 (GA 2026-07, [the
announcement](https://github.blog/changelog/2026-07-08-npm-install-time-security-and-gat-bypass2fa-deprecation/))
turns `allowScripts` off and `--allow-git` / `--allow-remote` to `none` by
default, so `preinstall`/`install`/`postinstall` and implicit `node-gyp`
builds become opt-in for every consumer.

- **The constraint:** a published package ships **no lifecycle script**. The
  family already complies by construction — the binaries arrive as platform
  packages, so nothing is built or fetched at install time
  (`ADR-FAMILY-DISTRIBUTION-083`).
- **Publish-time hooks are not affected.** `packages/testcard`'s `prepack` runs
  on `npm pack` and `npm publish`, both of which are still ours to run.
- **What the failure looks like if this is broken later:** not an error. The
  package installs, the binary is absent or stale, and the user reports the
  symptom. It is the same shape as `columns=0` — a silent regression the tool
  reports as success.
- **Not yet load-bearing here:** this machine runs 11.19.1 and CI pins Node 24,
  so v12's defaults are not in force on either. They will be when the runner
  image moves, and the constraint costs nothing to hold now.

## Bun `--compile` columns=0 defect (load-bearing workaround)

Bun's `--compile` produces binaries where `process.stdout.columns`/`rows`
report **0** (not undefined) even when `isTTY` is true — observed in
Alacritty; Ghostty reports the real winsize and is unaffected. The naive
`process.stdout.columns || 80` idiom catches `undefined` but **not** `0`, so
the compiled binary silently regresses to 80 columns on the affected
terminals — okuda behaving like Glow, the exact behaviour the origin doc
exists to abolish.

**Ghostty's `window-padding-y` insets the viewport, and the process cannot see
it.** Set to 18px, a full-bleed TUI shows two blank lines at the top that look
exactly like a layout defect; set to 0 they vanish (measured 2026-12-30 by the
operator, on `window-padding-x` too). The rows the process is told it has are the
rows it paints, so this is not a bug in either party — it is a reason the
geometry reading in a frame trace (`paint cols=… rows=…`) is the only fact about
the glass a program can hold, and the padding lives outside it. Confirmed by a published polyfill (`critique@0.1.140`,
`patch-terminal-dimensions.ts`) and Bun issue #23224 (TTY winsize reporting
is historically buggy across terminals).

**Workaround (in `src/width.ts` `terminalSize`):** treat `columns <= 0` as
falsy and fall back to `tput cols` / `tput lines`, which reads the winsize
directly via terminfo ioctl, bypassing Bun's broken path. `terminalCols()` /
`terminalRows()` are the single width source for both the streaming path
(`cli.ts`) and the TUI (`tui.ts` `dims()`). Verified on a real PTY: normal
case short-circuits, forced `columns=0` falls through to `tput` and returns
the true width.

The `tput` fallback is **load-bearing, not cosmetic**: a future Bun upgrade
that fixes the 0-bug does not make it redundant — it is the safety net for
the *next* winsize-reporting regression, and removing it reintroduces the
Alacritty failure. `tput` is present on every POSIX system with a terminfo
db; it is an implicit dependency of the compiled binary's width detection.

## Bun `--compile` signature defect (load-bearing re-sign)

`bun build --compile` emits a Mach-O whose adhoc, linker-signed
`CodeDirectory` carries **one stale page hash** — the last slot, which is
the only *partial* page (672 bytes at the tail of the `__LINKEDIT` symbol
string table). `codesign -vvv` reports `invalid signature (code or
signature have been modified)`, and macOS arm64 requires a **valid**
signature: the process is SIGKILLed on exec — exit 137, zero bytes, no
message. `zsh: killed` is that, and it reads exactly like a corrupt
artifact, a bad checkout, or a sandbox.

**macOS 26.6.2 tolerated it; macOS 27.0 does not.** Same bytes, same
compiler: the binary built 2026-09-16 ran twenty timed times on 2026-09-19
(`tmp/reload-cost-probe.py`) and was dead on 2026-09-21, the day after the
upgrade. Verified 2026-09-21, macOS 27.0 (26A428), arm64. The upgrade date
is in `system_profiler SPInstallHistoryDataType` — it is in no log this
silo keeps.

Four controls, and the first two are the ones that mislead:

| Binary | `codesign -vvv` | exec |
|--------|-----------------|------|
| as emitted | invalid signature | **exit 137** |
| re-signed `-s -` | valid on disk | exit 0 |
| signed, then +1 byte | failed strict validation | exit 0 |
| signature stripped | not signed at all | **exit 137** |

Bytes past `codeLimit` warn and the binary **runs** — so "trailing data" is
the plausible wrong answer. Stripping the signature is not a remedy either:
unsigned is killed too, so the requirement is a *valid* signature, not any
and not none.

**Workaround (in the `build` recipe):** the compile, then
`scripts/sign-binary.sh` to re-sign, then `scripts/signature-check.sh` to
verify. The re-sign must stay **after** the compile. The binary **shrinks** on
re-sign — 63,976,562 → 63,604,752 bytes — because Apple's `codesign` uses
16 KiB pages where the linker used 4 KiB. That is not damage.

`codesign` ships with macOS, so the re-sign adds no install — but it is a
**build dependency**, and the artifact's format decides what it means
(`ADR-BUILD-SIGNS-040`, amended 2026-10-22):

- **ELF (Linux native build).** No CodeDirectory, no signed pages. The sign step
  is a printed no-op and the check verifies the thing an ELF actually promises —
  that it *executes*.
- **Mach-O.** `codesign` re-signs where it exists. On a Linux host,
  `rcodesign` (apple-codesign — not in the Arch repos; the musl release binary
  works, 2026-10-22) is the same act: ad-hoc by default, `rcodesign sign okuda`.
  Measured against a cross-built darwin-arm64 artifact: superblob rewritten,
  flags `0x2`, every page hash still matching. `rcodesign verify` is **not** a
  verifier — it self-declares as *"known to be buggy"* and rejects a valid
  ad-hoc signature as *"no cryptographic signature present"* — so a Mach-O
  checked on a host without `codesign` exits **2, UNVERIFIED**, and never 0.

A Linux box therefore builds and gates natively today; minting a *darwin*
artifact from it (`bun build --compile --target=bun-darwin-arm64`) works too, but
its signature is unverifiable there. Run the gate where the artifact runs.

See `ADR-BUILD-SIGNS-040` and `docs/2026-09-21-the-page-the-signature-got-wrong.md`.

### `chroma` (verified 2026-10-22 on Linux x64, 2026-10-17 on macOS arm64 — BRF-FENCE-COLOUR)

- **Both platforms: the upstream release asset, not the package manager**
  (macOS corrected 2026-10-17). The asset is a single static Go binary, checked
  against the release's own `chroma-2.27.0-checksums.txt`, extracted and copied
  to `~/.local/bin/chroma` — which precedes `/opt/homebrew/bin` on this Mac's
  PATH, so it wins. `brew install chroma` was the previous macOS instruction and
  it installs **2.27.0 with no version metadata**: the binary is the right
  version and `chroma --version` prints `?-?-?`, so the pin could be neither
  proved nor disproved by the only instrument the test had. Same version, not the
  same bytes; a pin that cannot report is not a pin.
- **Linux x64** (verified 2026-10-22): `chroma-2.27.0-linux-amd64.tar.gz`. Not in
  the Arch repos; do not build from source, the pinned release is the same bytes
  everywhere.
- **The prover is `--version`**, which the release asset prints in full —
  `2.27.0-a6d00fe-…-2026-06-17T02:11:19Z` — and the package-manager build did not.
  That is the whole reason for the correction: `tests/fence-colour.test.ts`
  asserts the pin against this string, so the string has to exist.
- **Pinned bytes**: `tests/fence-colour.test.ts` pins chroma's terminal16
  `--style monokai` output exactly; a chroma major bump re-pins (the
  version above is the pin). The colour tests `skipIf` an absent binary —
  the renderer degrades the same way the tests do.
- **Pinned style — `--style monokai`** (2026-09-29, same day): the style is
  the emphasis *map* — which token class lands in which 16-slot — while
  the hues stay the terminal's palette (no TrueColor, no 256, no hex; the
  brief's "no styles" clause meant the hue palette, which terminal16 never
  emits). Measured out: the default (swapoff) quantises identifiers — the
  bulk of every fence — to ANSI-white 37, gray on every dark terminal;
  monokai's quantised hierarchy is the classic contrast structure (cyan
  keywords, yellow function names, full-white identifiers, dim comments).
  A style change re-pins the tests and the smoke — both carry the bytes.
- **The alias table is load-bearing**: chroma never rejects an unknown
  `--lexer` (plaintext fallback, exit 0, empty stderr), so the renderer
  validates tags against `chroma --list` before piping. The table is
  chroma's; okuda owns no extension→language map.

## The protocol deploy target — a sibling silo's inbox (verified 2026-10-10)

`just protocol-install` publishes `system.md` into `cool-pi-extensions`'s inbox
(`msgs/from-*`). It is a **message, not a write**: the sender owns the cut, the
**receiver owns `SYSTEM.md` and the commit**. The machine's runtime chain —

```
~/.pi/agent/AGENTS.md
  -> cool-pi-extensions/prompts/edinburgh-protocol.md
     -> cool-pi-extensions/SYSTEM.md
```

— is the runtime's *read* path; this silo no longer writes through it. Repointing
the runtime off the chain is an operator action, named and not automated.
`just protocol-check` `cmp`s each sibling's `SYSTEM.md` against `system.md` and
names who is behind. See `docs/2026-10-10-the-seam.md` (the seam rule) and
`docs/2026-10-10-the-impostor-symlink.md`.

## Verification discipline

- Preconditions in briefs verify tools listed here (existence, version, behaviour) before work starts.
- Re-verify on environment change (new machine, PATH change, major version bump) and update the Verified date.
- A missing dependency halts the brief — it does not get worked around silently.
- A *silent* regression (columns=0) is a missing dependency in disguise — the `tput` fallback is the verification that the terminal, not just the runtime, reports its width. Re-verify width detection on every Bun major bump, on more than one terminal emulator.
- **An artifact's precondition is a dependency too.** The build emitted an unrunnable binary for four days because nothing verified the signature — the same shape as columns=0, a silent regression the runtime reports as success. `scripts/signature-check.sh`, run by `just check` and by `just build`, is that verification. **Re-run it on every OS major bump**: macOS 27 changed which signatures it enforces, and the compiler did not change at all.
