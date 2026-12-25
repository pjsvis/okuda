---
date: 2026-12-20
kind: assessment — a 2011 Kobo Touch measured as a glass for the reading path; two families of option (the device renders, or okuda does), the cell arithmetic, the sixteen greys, and the tests that decide
lineage: the operator's question, 2026-12-20 — *"is our current build suitable for rendering on the Kobo Touch, can we use the 16 grey scale, opinion"* — against `docs/2026-10-06-the-eink-frame-is-a-second-host.md` (the e-ink class taxonomy and the Kindle precedent). Revised the same day: the draft's options matrix scored hardware fit and never asked whose renderer produces the page, which is the question that decides.
status: open — the sink route is proposed and untested; T0 through T5 below are unrun.
---

# The Kobo Touch is a glass, and the first question is whose renderer

> ◆ The Kobo can show okuda's output today and cannot run okuda today. Which of those two facts you build on decides the project: **a glass the host paints** costs zero renderer code, and **a viewer the device owns** costs okuda's entire page — its lists, its mermaid, its reference map.

Both routes work. They are not the same product, and the draft compared them as if they were.

## 1. Hardware baseline

| Fact | Value | Consequence |
| --- | --- | --- |
| CPU | i.MX508, `armv7l`, 800 MHz | no Bun (§3) |
| RAM | ~256 MB shared | a sink is free, a runtime is not |
| Panel | 6" Pearl, 800×600, 16 greys | **80×30 to 100×37 cells** (§5) |
| Input | zForce infrared touch | slow typing, fine paging |
| OS | embedded Linux, no signed boot | any binary via `KoboRoot.tgz` |
| Radio | 802.11 b/g/n only | no keyboard without powered OTG |

The panel is the only row that matters for rendering, and it is generous: 800×600 at a monospace cell holds the house's authoring width (79 columns) exactly.

## 2. The question the first matrix never asked

Every option on the table answers *"where does the code run?"*. None of the draft's rows answered **"whose renderer produces the page?"** — and that is the axis the verdict actually turns on, because it is the axis this silo already has a rule about: rendering is okuda's whole job, and the wire carries text (`decisions/028-wire-budget.md`).

| Family | Who parses the markdown | What the Kobo shows |
| --- | --- | --- |
| **Sink** | okuda, on the host | rows of text okuda composed, painted by a framebuffer tool |
| **Viewer** | the device's own renderer | the device's idea of what a document is |
| **Host** | okuda, on the Kobo | impossible — no Bun for `armv7l` |

The draft's recommendation was a **viewer**: push `.md`, let KOReader draw it. That is a good reading experience and it is not okuda on the Kobo — the loose lists, honoured soft returns, mermaid-to-ASCII and the derived reference map all stay on the host. The trade is defensible; the draft sold it as a hardware question and it is a product question. Naming it is the whole point of this section.

## 3. What the current build actually prints

Measured 2026-12-20 on the current binary, `bun run src/cli.ts <file> --width 80`, over the e-ink assessment of 2026-10-06 and the README:

| Document | Bytes | Lines | SGR | other escapes |
| --- | --- | --- | --- | --- |
| eink-frame doc | 18,191 | 222 | 473 | **0** |
| `README.md` | 9,007 | 149 | 279 | **0** |

Zero cursor control, zero OSC, zero private modes. The reading path asks a host for **colour, weight and layout** and nothing positional — which is the cheapest possible demand to satisfy on a slow panel, and the reason a text sink is byte-compatible with it by construction.

Three flags carry the whole adaptation:

- **`--width <cols>`** declares the glass instead of asking for it (`src/cli.ts:68`). This is the only width input a framebuffer has, because a framebuffer does not answer `TIOCGWINSZ`.
- **`--no-color`** strips colour and **keeps weight**: `roleBold`, `roleItalic` and `roleBoldItalic` survive `none` mode on purpose (`src/ansi.ts:126`). Measured: 77 bold runs in the 222-line document above, 35 in the README. What it does *not* keep is strikethrough (`src/ansi.ts:143` collapses `strike` to text) — so the claim at `docs/2026-10-06-the-eink-frame-is-a-second-host.md:21` that strikethrough survives to the panel is wrong for the current binary.
- **`--palette <name>`** resolves a named preset, and an unknown name is a hard error rather than a silent fallback (`src/cli.ts:278`). A role's value may be `""` (no ink) or a six-digit hex; the override file is `~/.config/okuda/palette.json` (`src/palette.ts:186`).

Colour is 24-bit truecolour with no 256 or 16-colour fallback (`src/ansi.ts:7`), emitted as `\x1b[38;2;R;G;Bm` (`src/palette.ts:174`). Nothing in the renderer knows what a grey level is — correctly, because that is the host's job. §6 is about handing the host a palette it can spend.

## 4. The options, re-scored

| Option | Renderer | Effort | Verdict |
| --- | --- | --- | --- |
| **A** — host + FBInk | okuda | a host painter | **Recommended** |
| **A′** — host + reader | okuda | one pipe | cheapest test (§4.1b) |
| **B** — `.md` in KOReader | KOReader | minimal | viable, other product (§4.2) |
| **C** — terminal emulator | via emulator | cross-compile | **declined** (§4.3) |
| **D** — EPUB | crengine | pandoc + sync | books only |
| **E** — cahier | MuPDF | one build | **declined** (§4.4) |
| **F** — okuda on device | okuda | — | **impossible** |

### 4.1 Option A — the host renders, FBInk paints

FBInk (`NiLuJe/FBInk`) is a CLI and library that prints text and images to an e-ink Linux framebuffer, handling the i.MX EPDC directly; it is tested on Kobo, and KOReader itself uses it. Its interface is shaped almost exactly like okuda's output: `-x`/`--col` and `-y`/`--row` are **cell** coordinates, `-C`/`--color` takes a named grey, `-b`/`--norefresh` draws in batch, `-W`/`--waveform` picks the refresh mode. That is a text sink with the arithmetic already done.

The painter is `~50` lines of host shell, sketched here as *proposal*:

```text
okuda doc.md --width 79 [--no-color | --palette eink]
  → split the output into pages of R rows
  → per line:  fbink -q -b -y <row> -x 0 -C <ink> "<line>"
  → per page:  fbink -q -s top=0,left=0,width=800,height=600 -W GC16
```

The batch-then-refresh split is the one non-obvious line: drawing seventy lines with a refresh each is seventy flashes, and `-b` exists precisely to avoid that — the page appears once, in one waveform, at one moment. Cell geometry and waveform policy are in §5.

### 4.1b Option A′ — the reader app as text sink

The same output one pipe cheaper: no FBInk, no painter, no framebuffer arithmetic. Render on the host, strip the escapes, push a `.txt`, read it in KOReader.

```sh
okuda doc.md --width 79 --no-color \
  | sed 's/\x1b\[[0-9;]*m//g' > /mnt/onboard/notes/doc.txt
```

The `sed` is load-bearing: `--no-color` strips colour and keeps weight on purpose (§3), so a bare `--no-color` writes `\x1b[1m` into the file. Stripped, escapes left: **0**, measured over `docs/style-guide.md`.

Three reasons this beats pushing the source (Option B) on this glass:

- **Mermaid.** This corpus is diagram-heavy, and a raw `.md` shows `flowchart LR` / `Stuff --> Things` as word soup on a 30-row panel; okuda's output shows the diagram. That is the difference between a document and a transcription of one.
- **Learned to the glass already.** Tables laid out, lists composed, every line wrapped at 79 — the reader's job becomes turning pages, not re-breaking a paragraph it did not compose.
- **`.txt` pages, `.md` scrolls.** *Proposed, verify on the glass:* the text provider is paginated where the markdown path hands you a `ScrollHtmlWidget` (§4.2). If it holds, `.md` is the *worse* experience of the two while looking like the simpler one.

Lost: colour, weight (a plain-text viewer shows neither), the silcrow jumps, the gold paths. Kept: headings, tables, fences, diagram art, the derived reference list as text. This is the route to run first, because it needs nothing but a working ssh and it answers the only question that matters — whether okuda's page is readable on this panel at all.

### 4.2 Option B — KOReader's own markdown, honestly described

The draft was right that KOReader renders `.md`; a first pass at this note doubted it and the source refuted the doubt. KOReader carries a 533-line converter (`frontend/apps/filemanager/lib/md.lua`) that turns markdown into HTML, used by the text viewer (`frontend/ui/widget/textviewer.lua:424`). Headings, fences, tables, emphasis, strikethrough and links all survive.

Two corrections to the draft's praise, both material on this glass:

- It renders into `ScrollHtmlWidget` — a **scrollable dialog**, not a paginated crengine document. There are no physical page turns on the markdown path, so the matrix's *"dynamic pagination"* claim does not hold. Scrolling is the ghosting case the same matrix warns about for Option A.
- Which provider a `.md` tap lands on — the scrollable text viewer or the paginated text provider — is a behaviour to observe on the device, not to assert from another repo's tree.

`minfolio.koplugin` does not exist. The thing being referred to is **Minfolio** (`kal-kaliper/minfolio-kindle`), a KOReader plugin that is a live-styled markdown **editor**, built and tested on a jailbroken **Kindle Paperwhite 5**. It is not a theme, and its Kobo behaviour is untested by its author. The draft's Task 2 premise died here.

### 4.3 Option C — declined, with reasons instead of adjectives

`inkvt` (`llandsmeer/inkvt`) is a real VT100 emulator for Kobo built on FBInk. It is also:

- **VT100**, which has no colour SGR — the 473 sequences a document emits become attributes or nothing, so the sixteen greys never reach the panel by this route.
- **Abandoned** — its author sold the Kobo and stopped active development.
- **Untested on this device** — built against a Libra H2O, experimental, "might brick your device", needs KFMon and an `arm-eabihf` cross-toolchain.

A terminal emulator buys a VT parser okuda's output does not need (0 non-SGR escapes, §3) and hides the grey levels the panel does have. That is the wrong half of the trade.

### 4.4 Option E — the cahier, and the pane it was written for

A **cahier** is one self-contained HTML file holding a document *and its references*, each reference a panel that slides over the page and closes back to where you were (`explainers/the-cahier.md`). `just html <doc>` builds one, and `html/` already holds a dozen between 113 and 837 KB.

It is the best artefact this silo makes for a glass, and it will not work on this one — for a structural reason, not a size one. Its whole mechanism is `position: fixed`, `transform: translateX(100%)`, `:target`, `content-visibility` and a `classList.toggle` script, over a theme written as **78 `var(--…)` references** (measured over `html/2026-11-05-the-cahier.html`). KOReader renders HTML through **MuPDF** (`frontend/ui/widget/htmlboxwidget.lua:251`, reached from `frontend/ui/widget/scrollhtmlwidget.lua:37`), which executes no script, resolves no custom property, and lays out no fixed element. Every mechanism the cahier owns is absent at once: panels are not parked off-screen, the theme collapses to browser defaults, and the document arrives with its references inlined in flow.

◆ The markdown route and the cahier route ride the **same engine** on this device. Routing to HTML does not buy a better renderer; it buys a bigger input to the same one, plus 78 unresolved custom properties. KOReader does wire HTML links to a tap callback (`frontend/ui/widget/scrollhtmlwidget.lua:27`) — the taps land on panels that never moved.

Two escape hatches, both unverified:

- **The Kobo's own browser**, if the firmware has one, executes the script — but WebKit of this vintage predates CSS custom properties, so the theme fails there too, and 333 KB on an 800 MHz core is a measurement, not a reading.
- **A glass with a browser** — an Android e-ink tablet — runs the cahier unmodified. That is the conclusion, and it is cheap: *the cahier needs no porting, it needs the pane it was written for.*

### 4.5 What none of these routes actuates

The silcrow and the map are a **keystroke loop**: `12` jumps to a file, the derived reference list is what you jump into, and both live in the TUI. This glass has no keyboard (§1: no Bluetooth, and OTG needs a powered Y-cable) and the TUI is excluded on refresh grounds (`docs/2026-10-06-the-eink-frame-is-a-second-host.md:60`).

| Route | Does `12` actuate? | Do references dereference? |
| --- | --- | --- |
| A′ / B — `.txt` or `.md` in KOReader | no, the digits are prose | no, the paths are plain text |
| A — FBInk painter | no, and by design | no, and by design |
| E — cahier in KOReader | n/a | links tap, panels never moved |
| E′ — cahier in a browser | n/a | **yes**, which is the format |
| okuda `--tui` over ssh | **yes**, fully | **yes**, with the map |

◆ **The silcrow is a terminal's substitute for a link**: the dashboard has no link protocol, so the actuator had to be manufactured out of two keystrokes and a guaranteed return. A browser has the link already; a touch panel has the tap. So "will our silcrows work on the Kobo" has one answer for every route — **no** — and it is a fact about the actuator the glass supplies, not about the routes.

What follows is not a workaround but a boundary: **a glass with no keyboard gets the page, not the apparatus.** On the Kobo the reference map is a list at the back of the book again, exactly as it is in print, and the argument for the silcrow — cheap actuation, cheap return — has nothing to attach to. Do not build a touch layer for it; if the references must be live on a glass, the glass is the one with the browser (E′), and that is a different device.

## 5. Cell arithmetic and the refresh policy

800×600 against a monospace cell, at three plausible sizes:

| Cell (w×h px) | Cols | Rows | Page | Notes |
| --- | --- | --- | --- | --- |
| 8×16 | 100 | 37 | 3,700 ch | house authoring width (79) fits with 21 to spare |
| 10×20 | 80 | 30 | 2,400 ch | 79 columns fits exactly; the generous reading size |
| 12×24 | 66 | 25 | 1,650 ch | below the contract — prose wraps mid-line, refuse it |

Two consequences, and both are the host's to honour:

- **Author to 79 columns** (`docs/style-guide.md`, the squint ladder). The middle row is the one to aim for: it holds the contract exactly, and it is legible at arm's length on Pearl's 167 ppi.
- **Diagrams get the receipt, not a wrap.** A mermaid fence wider than the glass is cut with `…` and reports `needs N cols`; it is never re-flowed. On a 79-column glass that receipt will fire on a real fraction of the corpus, and it decides whether this glass is for prose only. That is test T5, not an opinion.

The refresh policy is one line of policy with one failure mode each way:

- `GC16` — full flash, clean, ~1.7 s. Correct for a page turn.
- `DU` / `A2` — fast, partial, ghosts. Correct never, on a text page you are about to replace.
- `GL16` — the middle. Worth exactly one measurement (T4).

## 6. The sixteen greys

**They are reachable, and by name.** FBInk's `-C` takes `BLACK`, `GRAY1`…`GRAY9`, `GRAYA`…`GRAYE`, `WHITE`, or any `#RRGGBB` — fourteen greys between the two extremes, which is the panel's sixteen with the ends named. No dithering arithmetic is needed for flat text; `-D ORDERED` exists if a grey band appears.

**They will not survive our palette, and the failure is arithmetic, not taste.** Quantising the shipping `okuda` preset (`src/palettes/okuda.json`, 21 coloured roles) to sixteen linear-luminance bins, measured both ways round:

| Ground | Distinct greys reached | Worst collision |
| --- | --- | --- |
| dark (as authored) | 10 of 16 | 7 roles in one bin — `state-ok`, `blockquote`, `emphasis`, `table-key`, `diagram-text`, `table-header`, `link-text` |
| white (inverted) | 10 of 16 | the same seven, still one bin |

◆ Seven roles in one grey is not a hierarchy; it is a promise the renderer cannot keep. And the preset is tuned for ink *on black* — `body` is `""`, every other role is a light ink, which on white paper is a role that disappears.

So *"use the sixteen greys"* is not a quantiser problem — a quantiser reproduces the collapse faithfully. It is a **re-derivation**: four or five inks that separate body from heading from code from muted from alert, everything else falling to body ink, weight carrying what ink cannot. That is the artefact `docs/2026-10-06-the-eink-frame-is-a-second-host.md:117` already proposed, under a trigger at `:124` — *build it only if a glass in hand renders the output badly*. The arithmetic says the trigger will fire; the panel is still the only thing that can confirm it (§7, T3).

**The cheapest implementation is a preset, not a mode.** The palette system already accepts arbitrary hex per role, a per-role `""` for no ink, and a user override at `~/.config/okuda/palette.json` (`src/palette.ts:186`) — so a grey target is one JSON file today and one line in `PRESETS` (`src/palette.ts:141`) to ship it as `--palette eink`. No new emission path, no new protocol, and the greys stay hex, so any consumer that quantises gets the grey we chose rather than the grey it guessed. Proposed role values, for T2 and T3 to argue with:

| Role | Ink | Why |
| --- | --- | --- |
| `body` | `GRAY2` | body ink is explicit on a white ground — `""` inherits black, which is a decision the panel did not make |
| `heading` | `BLACK` | the one structural rank that must outrank body |
| `strong` | `BLACK` | weight does the work; a second dark ink would be a lie about hierarchy |
| `code-text` | `GRAY4` | a fence recedes and stays legible |
| `muted` | `GRAY7` | provenance, far |
| `alert`, `state-failed` | `BLACK` | a lamp without a colour is a glyph — the mark carries it |
| everything else | `""` | inherit body ink; the collision above is dissolved rather than resolved |

## 7. The tests, in the order that decides things

Each one has a failure that changes the plan, or it is not a test.

- ☐ **T0 — the binary paints.** Push FBInk (or find KOReader's) and run `fbink -q "ok"`. Fail: the sink route is not available and the whole of §4.1 is fiction. No fallback needed — this is a five-minute fact.
- ☐ **T1 — 79 columns land.** Render one document with `--width 79 --no-color`, paginate by the middle row of §5, paint. Fail: a line overruns the right edge, the cell assumption is wrong, recut the geometry before reading anything.
- ☐ **T2 — one ink or five.** The same page at `-C BLACK` (one ink, weight only) and with the proposed preset. Pass: the bold-lead column is findable at arm's length. This is the squint test (`docs/2026-10-12-the-squint-test.md`) moved to glass.
- ☐ **T3 — the collision, seen.** A page carrying a blockquote, an emphasised phrase and a table. Pass: the three are distinguishable *or* deliberately not — the seven-way bin is the finding, so T3 either refutes the preset table in §6 or cashes it.
- ☐ **T4 — the waveform.** One seven-page read at `GC16` and one at `GL16`, count the pages that need a manual flash. Fail: only the full flash survives, and the page-turn cadence is a flash per turn — a real cost, paid once per page, not per session.
- ☐ **T5 — the diagram width.** Render a document with a mermaid fence at 79 columns and read the receipt. Fail for any diagram that needs more: the glass is prose-only, and that bounds the project rather than the renderer.

Tests T1–T4 are one afternoon and they are the whole of the go/no-go. Of §8, only shell access is needed before they can run.

## 8. Access & modding (the precondition, not the project)

Compressed from the draft; unchanged in substance, unverified in detail.

- **No account needed.** Kobo setup can be completed offline; the draft's `INSERT INTO user` against `.kobo/KoboReader.sqlite` over the USB mass-storage mount is the known route.
- **Mods survive vendor updates** when installed as `KoboRoot.tgz` into `.kobo/`, which the updater extracts into `/mnt/onboard/.adds/`. NickelMenu hooks the stock Qt UI via `libnickel` preloading.
- **Keep the library index clean** — `ExcludeSyncFolders` in `[FeatureSettings]` of `.kobo/Kobo/Kobo eReader.conf` must exclude the notes directory, or Nickel parses every note into the library:
  `ExcludeSyncFolders=\\.(?!kobo|adobe).*?|notes`
- **Shell access**, in preference order: the `ssh-enabled` marker file in `.kobo/`; KOReader's Dropbear on port `2222` with `authorized_keys` in `.adds/koreader/settings/SSH/`; a standalone Dropbear spawned from a NickelMenu item.
- **Legacy SCP**, if the embedded Dropbear has no SFTP subsystem: `scp -O -P 2222 doc.md root@kobo.local:/mnt/onboard/notes/`.
- **Wi-Fi sleeps** after touch inactivity. For a push loop, keep it alive in KOReader's network settings and treat a timeout as a retry, never as an error.
- **Storage** upgrades by cloning the internal microSD (`dd`) and growing `/mnt/onboard`. Not needed for a sink that holds one page.

## 9. Open decisions

- ☐ **Is okuda's page worth the painter, or is KOReader's page good enough?** §2 says this is the real question and neither route is wrong. The cheap answer is **A′** (§4.1b): render, strip, push a `.txt`, read one document. If that reads well, the painter in §4.1 buys colour and cadence rather than viability; if it does not, KOReader was always the answer and no brief is owed.
- ☐ **Does the palette re-derive to five inks or four?** T3 decides; the table in §6 is a proposal with citations, not a finding.
- ☐ **Is `--palette eink` shippable as a preset, or does it stay a user override?** A preset is one line plus a JSON; the override costs zero code but lives outside the silo, which clause 3 of the protocol distrusts.
- ⸮ **A touch layer for the reference map is parked, not rejected.** It needs an actuator (§4.5) and the only one this glass offers is a tap on an anchor — which is the cahier's mechanism, on a device that cannot run it. It revives on a browser-capable pane, not here.
- ⸮ **The EPUB route (Option D) is parked, not rejected.** It wins the moment the corpus stops being notes.
- ✗ **On-device okuda is closed.** No Bun for `armv7l`; `docs/2026-10-06-the-eink-frame-is-a-second-host.md:73` reached the same verdict for the Kindle a month earlier, and nothing has changed.
