#!/usr/bin/env bun
/**
 * glass.ts — what the SCREEN holds, at a declared size.
 *
 * `expect` reads bytes; a byte stream can be correct while the screen is wrong.
 * A chrome row one cell too wide is a wrap, and a wrap only exists on a grid —
 * so the defect that cost two sittings (2026-12-25: the footer ran one cell past
 * a 44-column pane, the frame became taller than the glass, the terminal
 * scrolled, and the first row it took was the top margin) was invisible to every
 * instrument we had and obvious to this one.
 *
 * So: allocate a real pty at the declared size with tmux (which also gives the
 * grid, not the bytes), run the TUI on it, wait for the first frame, and read
 * the rows a reader would see.
 *
 * The verdict is a gate, not a picture:
 *   - **the margin** — row 1 is blank. It is chrome (`TOP_MARGIN`), so it is the
 *     first casualty of a frame taller than the pane.
 *   - **the bottom edge** — the footer occupies the last row. Same cause, other
 *     end: a frame that scrolled leaves a blank row under the badge.
 *   - **the width** — no visible row exceeds the declared columns.
 *
 * Usage:
 *   just glass <file> <cols> [rows]      # 24 rows by default
 *   bun scripts/glass.ts docs/help.md 36
 *
 * Runs the SOURCE (`bun src/cli.ts`), never the built binary: a stale binary
 * would fail this gate for the wrong reason, and the gate is about the tree.
 */

import { join } from "node:path";
import { displayWidth } from "../src/width";

const ROOT = join(import.meta.dir, "..");

const NAME = `glass-${process.pid}`;

/** One `tmux` call; stdout as text, never a thrown error. Pure-ish. */
function tmux(args: string[]): { ok: boolean; out: string } {
  const r = Bun.spawnSync(["tmux", ...args], { stdout: "pipe", stderr: "pipe" });
  const out = r.stdout.toString() + r.stderr.toString();
  return { ok: r.exitCode === 0, out };
}

const [file, colsArg, rowsArg] = process.argv.slice(2);
/** A positive integer, or the fallback. `Number("")` is 0, and a shell passing
 *  an empty extra argument would otherwise produce `tmux -y 0` — "height
 *  invalid" from a gate whose only job is to be boring. */
const size = (raw: string | undefined, fallback: number): number => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};
const cols = size(colsArg, 0);
const rows = size(rowsArg, 24);

if (!file || !Number.isFinite(cols) || cols < 8 || cols > 500) {
  process.stderr.write("usage: just glass <file> <cols> [rows]\n");
  process.exit(2);
}

if (!tmux(["-V"]).ok) {
  process.stderr.write("glass: tmux is not on PATH — it is the grid authority this instrument needs\n");
  process.exit(2);
}

/** The pane's rows, or null while nothing has painted yet. */
function capture(): string[] | null {
  const { ok, out } = tmux(["capture-pane", "-p", "-t", NAME]);
  if (!ok) return null;
  const rowsOut = out.split("\n");
  if (rowsOut.at(-1) === "") rowsOut.pop(); // the capture's own terminator
  return rowsOut;
}

const command = `cd ${JSON.stringify(ROOT)} && exec bun src/cli.ts ${JSON.stringify(file)} --tui`;
tmux(["kill-session", "-t", NAME]);
const spawned = tmux(["new-session", "-d", "-s", NAME, "-x", String(cols), "-y", String(rows), command]);
if (!spawned.ok) {
  process.stderr.write(`glass: tmux could not start a session: ${spawned.out}\n`);
  process.exit(2);
}

// The first frame: the footer's affordance is the last thing painted, so its
// presence means the whole frame landed. Bounded, because a hung TUI must fail
// this gate rather than hang the loop.
let grid: string[] | null = null;
for (let i = 0; i < 40; i++) {
  Bun.sleepSync(100);
  const g = capture();
  if (g && g.some((r) => r.includes("? help"))) {
    grid = g;
    break;
  }
}
tmux(["kill-session", "-t", NAME]);

if (!grid) {
  process.stderr.write(`glass: ${file} @ ${cols}x${rows} — no frame painted (a hung TUI is a failure)\n`);
  process.exit(1);
}

const first = grid[0] ?? "";
const last = grid.at(-1) ?? "";
// The width authority is the renderer's own (`displayWidth`), not a count of
// characters: a wide glyph is two cells, and this instrument must agree with the
// thing it is measuring.
const visible = (s: string): number => displayWidth(s);

// The margin: row 1 is blank. `trim()` because a frame may pad it.
const marginHeld = first.trim() === "";
// The bottom edge: the footer owns the last row.
const footerAtBottom = last.includes("? help");
// The width: a row wider than the glass is the wrap that scrolled the frame.
const widest = Math.max(...grid.map(visible));

const line = (label: string, ok: boolean, detail: string): string =>
  `  ${ok ? "\u2713" : "\u2717"} ${label.padEnd(14)} ${detail}`;

process.stdout.write(
  `glass — ${file} @ ${cols}x${rows}\n` +
    line("margin", marginHeld, marginHeld ? "(blank)" : `row 1 holds text: ${JSON.stringify(first.slice(0, 40))}`) +
    "\n" +
    line("bottom edge", footerAtBottom, footerAtBottom ? `footer on row ${rows}` : `row ${rows} holds: ${JSON.stringify(last.slice(0, 40))}`) +
    "\n" +
    line("width", widest <= cols, `widest row ${widest} of ${cols}`) +
    "\n",
);

const failures = [marginHeld, footerAtBottom, widest <= cols].filter((ok) => !ok).length;
process.stdout.write(failures === 0 ? "verdict: HELD\n" : `verdict: ${failures} defect(s)\n`);
process.exit(failures === 0 ? 0 : 1);
