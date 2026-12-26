# okuda — silo workflow

Work cycle: **brief → branch → implement → check → review → debrief**

## User commands

- `just info` — what is this project?
- `just orient` — live state: branch, changed files, last commit, registry counts
- `just --list` — full recipe inventory, operator tools included

## Viewing

- `okuda <file.md>` — render to stdout (one-shot)
- `okuda <file.md> --watch` — re-render on change + resize (streaming canvas)
- `okuda <file.md> --tui` — control plane: alternate screen, viewport scroll, Gloam footer. Falls back to streaming under `NO_COLOR` / `TERM=dumb` / non-TTY.
- `cat doc.md | okuda` — stdin piping
- `okuda <file> --symbols=plain` — the **ASCII repertoire**, for a glass whose face
  lacks the symbol set: `✓ → [x]`, `≫ → >>`, `⋮ → :`, `∑ → sum`, `π → pi`, `H₂O →
  H_2O`, and the rest of what `PLAIN_SYMBOLS` maps. Box drawing, block elements,
  Braille, Latin-1 and General Punctuation are **kept** in both modes — the grid and
  the address grammar are not the variable. `OKUDA_SYMBOLS=plain` is the set-once
  form. The mode is always *declared*, never inferred from the font: two machines
  running the same command produce the same bytes (`BRF-SYMBOL-PLAIN`,
  `just fonts` tells you whether your face needs it).
- `okuda <file> --no-color --width <cols>` — the **sink payload**: every hue dropped,
  the glass width declared. For anything that is not a terminal — an e-ink panel, a
  pager writing a fixed page, a pipe with no tty. (Bold and italic survive
  `--no-color` by design; strip SGR host-side if the sink paints escapes literally.)
- `okuda <file> --pair '#bg/#fg'` — the **comparison override**: this process paints
  the ground (`48;2`) and the body ink into its own bytes, and the identity line
  carries the declaration and its ratio. `OKUDA_PAIR` is the set-once form; the flag
  wins over it. It is *not* the operating control — the figure-ground pair belongs
  in the host's theme slot, where a stored colour can say which colour space it is
  read in (`ADR-PAIR-HAS-A-HOME-092`, `just pin <rung>`). Use this to see one
  document on a ground the machine is not on; use `just fgp` to compare grounds side
  by side. `--no-color` outranks it, and `--tui --pair` is refused: inside the
  control plane the ground is the host's to own.

**Leaving the control plane** — `q`, `Esc`, or double-tap `00`. The hints
row leads with `00 off`: the exit is the first thing a help surface owes a
reader, not the last. Single keys are motions (`j/k`, `␣/b`, `g/G`), two
digits are tokens (`77` export this document as one HTML artefact, `88` edit it
in the editor, `99` clone it into a new instance, `12`–`98` jump to a reference). The whole grammar is
`docs/keymap.md`.

## Operator commands

- `just ship` — the full gate: tests → check → build → install → fresh. Run before push.
- `just pdf <file.md>` — the **paper rung**: the same render, printed. Colour PDF
  with no silcrows (on paper they cannot resolve) and the ink mirrored dark on
  white (paper is charged by the page), written to `tmp/paper/`.
  `--width <cols>` and `-o <out.pdf>` pass through: `just pdf docs/showcase.md`
- `just glass <file> <cols> [rows]` — **what the screen holds** at that size, on a
  real tmux pty: is the top margin blank, is the footer on the last row, is any row
  wider than the glass. It is a gate (exit 1 on a defect), not a picture, because a
  chrome row one cell too wide is a wrap — and a wrap only exists on a grid, where
  `expect` reads bytes. Runs the source, never the built binary.
- `just fresh` — is the binary on PATH this checkout's HEAD? (stale-binary gate)
- `just search-smoke` — proves the gloam `-g` content search end to end, no TTY: freshness → merge → fzf. Custom scenario: `bash scripts/search-smoke.sh <query> <expected-path>`
- `just search-replay` — opens the exact picker instance standalone: prints the entry stream + argv, then runs interactive fzf with nothing between you and it. Custom query: `just search-replay load bearing`
- `just scan` — search the silo with the dialect **and** the coverage pinned: ripgrep by absolute path, ERE, `-uu` so gitignored `tmp/` is searched, `node_modules/` excluded and stated on stderr. Prefer it to a bare `grep` — the shell's `grep` is a shimmed toybox where `\|` is a literal, so a pattern legal in both dialects returns a plausible `0`. Custom paths: `just scan 'it\(|describe\(' src/ tests/`
- `just check` — registry sync gate; fails (exit 1) on MISSING or STALE entries. Run before every commit.
- `just reg-sync` — check registries for drift
- `just reg-sync-fix` — regenerate indexes from filesystem
- `just reg-briefs` / `reg-decisions` / `reg-debriefs` / `reg-playbooks` — list one registry

## Dogfood sessions

- `just open` — the picker over the silo pages: `&next.md` (the decision table), `&briefs.md` (the registry state table), `&ear.md` (the listening queue), `&speak.md` (the speech vector), `&stack.md` (the map). The list is a `ls '&'*.md` glob, so it cannot drift from the pages that exist.
- `just palette-audit` — the three audit exhibits in sequence (quit each to advance); the rig BRF-PALETTE-AUDIT names. Revisit when the brightness controller lands — the exhibits gain their α extremes.
- Older sessions live elsewhere in the menu: `just dogfood` (α), `just showcase` (the grammar tour), `just chip` / `keyboard-dogfood` / `stamp` (build group).

## Searching

One mode, live (ADR-030 + the filter model): **`gloam` is the search.**

- **No text → the shelf**: the silo's root documents only — arrive, see
  the top level. The `&`-family and the root content documents are the
  whole floor.
- **Text → the dive**: every keystroke recomputes the ranked corpus
  results — registry callsign hits, body matches with the matching line
  as evidence, filename matches. Root files are not destinations in the
  dive; the shelf steps aside once intent is expressed.
- Enter reads; Esc returns with your query; bare arguments resolve in
  order (existing file → read; callsign shape → registry; anything else
  → query). `gloam -g <query>` survives as a seed alias.
- `okuda --entries "<query>"` prints the raw entry stream (the reload
  target; handy for debugging).

## Troubleshooting

- **Staircase output after a killed picker** (`stty sane`): a hard-killed
  fzf/okuda can't restore the terminal; raw mode leaks into the shell and
  every subsequent line staircases. `reset` also works.
- **`fresh: FAIL — binary is X, checkout is Y`**: run `just ship` — the
  stale-binary gate is doing its job.

## Standing rules

- Never commit to `main`: branch `feat/<name>`, one logical change per commit.
- `just check` must pass before every commit.
- A new document and its registry entry land in the same commit.

Live state is `just orient`'s job. This page is static by design.
