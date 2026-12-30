#!/usr/bin/env bun
/**
 * frame-log.ts — read the frame trace, so a side-by-side is a comparison.
 *
 * `OKUDA_FRAME_LOG` writes one line per frame event (`src/tui.ts:frameTrace`):
 * which card was chosen and why, the geometry the pane reported, the width the
 * last frame was rendered at, its longest line, and the scroll offset. It exists
 * because the visual glitches of 2026-10-06/07 were races nobody could pin by
 * looking.
 *
 * **Two panes are not a comparison until they report the same facts.** Dogfooding
 * on Rex and Herdr produced a chip that looked different in each — and no receipt
 * saying whether the two panes had even been handed the same palette, at the same
 * geometry. That question is answerable from the log and was not being asked, so
 * this reads it and says so.
 *
 * Usage — the short form, which is the point:
 *
 *   OKUDA_FRAME_LOG=/tmp/okuda-frames gloam docs/x.md    # in each pane
 *   just frames                                          # no arguments
 *
 * A *directory* makes the TUI write `<term_program>-<pid>.log` into it, so the
 * filename names the host being compared. With no arguments this reads that
 * directory and takes the newest trace from each distinct host; explicit paths
 * still work when there is one trace and one known name.
 *
 * One row per log; with two or more, the differences that would invalidate a
 * visual comparison are named. `--json` prints the readings instead of the table.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** What one session's trace says. Absent fields are absent honestly: a log that
 *  never recorded a card line did not choose a card, and saying so is the point. */
export interface Reading {
  file: string;
  /** `card <name> — <why>`: the chooser's own receipt. */
  card: { name: string; why: string } | null;
  /** The last geometry the pane reported, from `paint cols=… rows=…`. */
  cols: number | null;
  rows: number | null;
  /** The width the last frame was rendered at, and its longest line. */
  renderWidth: number | null;
  maxline: number | null;
  /** How many frames were painted — a session that never painted is a launch that
   *  quit before the first frame, not a rendering difference. */
  paints: number;
  /** The trace's own tty claim (`tty=<cols>x<rows>`), beside our resolved pair. */
  tty: string | null;
}

const num = (s: string | undefined): number | null => {
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

/** Parse one trace. Pure — the caller reads the file. */
export function parseLog(text: string, file = ""): Reading {
  const out: Reading = { file, card: null, cols: null, rows: null, renderWidth: null, maxline: null, paints: 0, tty: null };
  for (const line of text.split("\n")) {
    // `card light — on #ffffff: dark ink 1.55:1 vs light ink 10.89:1`
    const card = line.match(/card (\S+) — (.*)$/);
    if (card) out.card = { name: card[1]!, why: card[2]!.trim() };
    // `paint cols=80 rows=24 tty=0x0 render=80 scroll=0`
    const paint = line.match(/paint cols=(\d+) rows=(\d+) tty=(\S+) render=(\d+)/);
    if (paint) {
      out.paints += 1;
      out.cols = num(paint[1]);
      out.rows = num(paint[2]);
      out.tty = paint[3]!;
      out.renderWidth = num(paint[4]);
    }
    // `render width=80 maxline=78 lines=498`
    const render = line.match(/render width=(\d+) maxline=(\d+) lines=(\d+)/);
    if (render) {
      out.renderWidth = num(render[1]);
      out.maxline = num(render[2]);
    }
  }
  return out;
}

/** The differences that make a visual comparison untrustworthy, named. Empty
 *  means the two readings were taken under the same facts. Pure. */
export function disagreements(a: Reading, b: Reading): string[] {
  const out: string[] = [];
  const an = a.card?.name ?? "none";
  const bn = b.card?.name ?? "none";
  if (an !== bn) out.push(`card: ${an} vs ${bn} — two palettes were painted, so the looks differ by construction`);
  if (a.cols !== null && b.cols !== null && a.cols !== b.cols) out.push(`cols: ${a.cols} vs ${b.cols}`);
  if (a.rows !== null && b.rows !== null && a.rows !== b.rows) out.push(`rows: ${a.rows} vs ${b.rows}`);
  if (a.renderWidth !== null && b.renderWidth !== null && a.renderWidth !== b.renderWidth)
    out.push(`render width: ${a.renderWidth} vs ${b.renderWidth} — the same document was composed differently`);
  if (a.paints === 0 || b.paints === 0) out.push("a log with no paint is a launch, not a rendering — compare again");
  return out;
}

/** Where a directoryless run looks: `OKUDA_FRAME_LOG` when it is a directory,
 *  else this. **A literal path, not `os.tmpdir()`** — the panes were launched with
 *  a directory the operator typed, and a default that resolves somewhere else
 *  (`/var/folders/…` on macOS) makes the no-argument form look in a directory
 *  nobody wrote to. Measured 2026-12-30: two panes into `/tmp/okuda-frames`, and
 *  `just frames` reported no traces. The copy-pasteable hint and the default must
 *  be the same string. */
export const DEFAULT_TRACE_DIR = "/tmp/okuda-frames";

/** **The newest trace per host.** Two panes are compared by *which host* said
 *  what, so the key is the host in the filename — a directory accumulates runs,
 *  and the interesting pair is the latest of each, not the latest two (which
 *  would be one host twice if it was restarted). Pure: entries in, chosen out. */
export function chooseLogs(entries: { path: string; program: string; mtimeMs: number }[], limit = 2): string[] {
  const newest = new Map<string, { path: string; mtimeMs: number }>();
  for (const e of entries) {
    const held = newest.get(e.program);
    if (!held || e.mtimeMs > held.mtimeMs) newest.set(e.program, { path: e.path, mtimeMs: e.mtimeMs });
  }
  return [...newest.values()]
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .slice(0, limit)
    .map((e) => e.path)
    .reverse(); // oldest first, so the comparison reads left to right in wall time
}

function table(readings: Reading[]): string {
  return readings
    .map((r) => {
      const card = r.card ? r.card.name : "none";
      const geom = `${r.cols ?? "?"}×${r.rows ?? "?"}`;
      return `${r.file.padEnd(28)} card ${card.padEnd(8)} ${geom.padEnd(9)} render ${r.renderWidth ?? "?"} · maxline ${r.maxline ?? "?"} · ${r.paints} paint(s)`;
    })
    .join("\n");
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const json = argv.includes("--json");
  const given = argv.filter((a) => !a.startsWith("--"));
  const configured = process.env.OKUDA_FRAME_LOG;
  const dir =
    configured && existsSync(configured) && statSync(configured).isDirectory() ? configured : DEFAULT_TRACE_DIR;
  let files = given;
  if (files.length === 0) {
    if (!existsSync(dir)) {
      process.stderr.write(
        `frame-log: no traces in ${dir}\n` +
          "  Set OKUDA_FRAME_LOG to a directory and launch in each pane:\n" +
          `    OKUDA_FRAME_LOG=${dir} gloam <doc>\n`,
      );
      process.exit(2);
    }
    const entries = readdirSync(dir)
      .filter((n) => n.endsWith(".log"))
      .map((n) => {
        const path = join(dir, n);
        return { path, program: n.replace(/-\d+\.log$/, ""), mtimeMs: statSync(path).mtimeMs };
      });
    files = chooseLogs(entries);
    if (files.length === 0) {
      process.stderr.write(`frame-log: ${dir} holds no .log files — launch a pane with OKUDA_FRAME_LOG set to it.\n`);
      process.exit(2);
    }
  }
  const readings: Reading[] = files.map((f) => {
    if (!existsSync(f)) {
      process.stderr.write(`frame-log: no trace at ${f}\n`);
      process.exit(2);
    }
    return parseLog(readFileSync(f, "utf8"), f);
  });

  if (json) {
    const pairs = readings.slice(1).map((b) => ({ a: readings[0]!.file, b: b.file, disagree: disagreements(readings[0]!, b) }));
    console.log(JSON.stringify({ readings, comparisons: pairs }, null, 2));
    process.exit(0);
  }

  console.log(table(readings));
  if (readings.length > 1) {
    console.log("");
    const bad = readings.slice(1).flatMap((b) => disagreements(readings[0]!, b));
    if (bad.length === 0) console.log("same facts — the panes were handed the same card at the same geometry; a visual difference is a host difference.");
    else for (const d of bad) console.log(`  ${d}`);
  }
  process.exit(0);
}
