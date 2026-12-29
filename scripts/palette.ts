#!/usr/bin/env bun
// ── palette.ts — the one palette, projected onto the sixteen slots ──
//
//  `just palette` prints the frame every target is generated from: the glass
//  pair, the sixteen ANSI positions with the reading that earns each one, the
//  keys a libghostty theme carries outside the slots, and the identity hues a
//  sixteen-slot frame cannot hold.
//
//  The arithmetic and the table live in `src/frame.ts`; this file prints them
//  and holds the exit status. **Nothing here writes.** Emitters are phase 3
//  (Ghostty's `.conf` and Herdr's JSON wrapper) and phase 4 (Rex's theme blob),
//  and each is a declared crossing with its own receipt — a reading that also
//  writes is the shape this silo keeps refusing.
//
//  Usage:
//    bun scripts/palette.ts            # the frame and the projection, on stdout
//    bun scripts/palette.ts --json     # the same rows, for a machine
//    bun scripts/palette.ts --gate     # defects only; exit 1 if there are any
import { GLASS, resolveFrame, frameProblems, frameText } from "../src/frame";

const args = process.argv.slice(2);
const rows = resolveFrame();
const problems = frameProblems(rows);

if (args.includes("--json")) {
  console.log(
    JSON.stringify(
      {
        rung: GLASS.rung,
        glass: {
          ground: GLASS.ground,
          ink: GLASS.ink,
          cursor: GLASS.cursor,
          cursorText: GLASS.cursorText,
          selection: GLASS.selection,
          selectionInk: GLASS.selectionInk,
        },
        slots: rows,
        problems,
      },
      null,
      2,
    ),
  );
} else if (args.includes("--gate")) {
  for (const p of problems) console.error(`palette: ${p}`);
  if (problems.length === 0) console.log(`palette: ${rows.length} slot(s), ${problems.length} problem(s) — the frame holds`);
} else {
  console.log(frameText(rows));
  console.log("");
  console.log(
    problems.length === 0
      ? `verdict: HELD — ${rows.length} slots, every one a colour the ink or the glass holds.`
      : `verdict: ${problems.length} problem(s)\n` + problems.map((p) => `  ${p}`).join("\n"),
  );
}

process.exit(problems.length === 0 ? 0 : 1);
