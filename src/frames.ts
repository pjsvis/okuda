/**
 * frames.ts — the frame helpers (BRF-PAGED-OKUDAGRAM, ADR-031 frame
 * mode, keyboard-controls [01]) and the step's two strides
 * (BRF-OKUDAGRAM-STEP: page and paragraph).
 *
 * Naming: no attribution prefix. Artifacts are named for what they are —
 * a diagram, a frame, **the render** (ADR-RETIRE-OKUDAGRAM-066), which
 * completes the role table in ADR-RENDERER-READER-029. Okuda's screens are
 * cited in prose as the inspiration for the readable range — distance,
 * detail, structure, colour — and nothing of ours wears his name.
 *
 * The rule, from the brief: **a frame is a header and its content, from
 * the header to the next header (or EOF).** The frame fills the reading
 * area from its top — the glass spends one row of margin above that area,
 * which is chrome and never content (`TOP_MARGIN`, `src/tui.ts`); content
 * shorter than the glass leaves blank below (the boundary — step on);
 * content taller is slippy within.
 *
 * Pure functions over the rendered line array — derived per use, no
 * state. The heading detection reads the *rendered* lines (ANSI
 * stripped, margin removed): a heading is a line starting with `#`.
 */

/** Strip SGR sequences and the 2-char left margin the TUI adds. */
const bare = (line: string): string => line.replace(/\x1b\[[0-9;]*m/g, "").replace(/^ {1,2}/, "");

/** Indices of rendered heading lines (`#`–`######` at line start).
 *
 *  **Naive on purpose**: a heading that wraps repaints its badge on every
 *  continuation row, so this returns N indices for one source heading. The
 *  READER's frames must use `renderedHeadings` (`src/heading.ts`), which
 *  collapses a badge run into one logical heading — this one is the glyph test,
 *  and it is right only for lines whose headings do not wrap. */
export function headingLines(lines: string[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^ {0,2}#{1,6} /.test(bare(lines[i]!))) out.push(i);
  }
  return out;
}

/** The frame containing `line`: its heading index and the exclusive
 *  end (next heading, or EOF). */
export function frameBounds(
  headings: number[],
  total: number,
  line: number,
): { index: number; start: number; end: number } {
  let index = 0;
  for (let i = 0; i < headings.length; i++) {
    if (headings[i]! <= line) index = i;
    else break;
  }
  const start = headings[index] ?? 0;
  const end = index + 1 < headings.length ? headings[index + 1]! : total;
  return { index, start, end };
}

/** The scroll offset of the frame `step` frames from the one containing
 *  `line`, clamped to the document. Step -1 from mid-frame snaps to the
 *  CURRENT frame's header first (you are inside it); the next -1 goes
 *  to the previous — the standard outline-navigation ergonomic. */
export function snapFrame(
  headings: number[],
  total: number,
  line: number,
  step: number,
): number {
  if (headings.length === 0) return line;
  const { index, start } = frameBounds(headings, total, line);
  if (step < 0) return line > start ? start : headings[Math.max(index + step, 0)]!;
  const next = Math.min(index + step, headings.length - 1);
  return headings[next]!;
}

/** The step's seam overlap (BRF-OKUDAGRAM-STEP): the last line of the
 *  previous glass is the first line of the next. Overlap, not gap —
 *  the seam lines are shown twice rather than hidden twice. One line
 *  is the elision ladder's bottom rung; dogfood raises it, never
 *  lowers it below the invariant. */
export const STEP_OVERLAP = 1;

/** The contiguous page step (BRF-OKUDAGRAM-STEP): advance the scroll
 *  by one coverage unit — (glass height − overlap) lines — never by a
 *  header-to-header leap. Pure; the caller clamps to maxScroll. */
export function pageStep(scroll: number, height: number, step: number): number {
  const stride = Math.max(1, height - STEP_OVERLAP);
  return Math.max(0, scroll + step * stride);
}

/** **A paragraph starts with a word.** A block start must carry a letter or a
 *  digit: a rule (`─────`), the block terminator (`█ ── █`) and a fence marker
 *  are *furniture* — they separate blocks and are not blocks. Without this,
 *  `}` lands on a table's closing rule, which is the one element on the page
 *  that claims nothing (dogfood find, 2026-12-25; see the style guide's
 *  no-horizontal-rules entry for why the rule is discouraged and this is still
 *  a reader defect — an author cannot make a rule not be a separated line). */
const startsBlock = (line: string): boolean => /[\p{L}\p{N}]/u.test(bare(line));

/** Indices of paragraph-start lines (BRF-OKUDAGRAM-STEP, the VI
 *  stride): the first line of each blank-separated block **that carries text**,
 *  over the rendered array. A paragraph is the unit the voice interface steps
 *  by — the shared definition speak-md must honour or the screen and
 *  the voice desync. A code block's internal blank lines split it (the fence
 *  markers do not survive render): every line stays reachable, which is the
 *  invariant; unit purity inside fences is dogfood's to request. Pure. */
export function paragraphStarts(lines: string[]): number[] {
  const out: number[] = [];
  let inBlock = false;
  for (let i = 0; i < lines.length; i++) {
    const text = startsBlock(lines[i]!);
    if (text && !inBlock) out.push(i);
    inBlock = text;
  }
  return out;
}
