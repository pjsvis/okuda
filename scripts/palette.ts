#!/usr/bin/env bun
// ── palette.ts — the one palette, projected onto the sixteen slots ──
//
//  `just palette` prints the frame every target is generated from: the glass
//  pair, the sixteen ANSI positions with the reading that earns each one, the
//  keys a libghostty theme carries outside the slots, and the identity hues a
//  sixteen-slot frame cannot hold.
//
//  The arithmetic and the table live in `src/frame.ts`; this file prints them,
//  emits the three target formats, and holds the exit status. **No emitter
//  writes a file.** Each prints an artifact on stdout and declares its losses on
//  stderr — the losses are the operator's to read at the moment of the paste,
//  and a note written into the artifact would be a comment the format may not
//  have (Herdr's and Rex's wrappers are JSON; only Ghostty's conf takes one).
//
//  Three targets, three wrappers, one projection:
//    ghostty   `palette = N=#hex` and the six surface keys — the libghostty
//              shape, which Herdr vendors (its `THIRD-PARTY-NOTICES` carries
//              `vendor/ghostty`) but does not read as a conf.
//    herdr     the same sixteen hexes in the JSON wrapper Herdr reads. It has no
//              `cursorText` and no `selectionInk`, so two glass keys are lost.
//    omarchy   the re-themer's own keys, which carry **more** identity than the
//              frame — `accent` (heading) and `brown` (table-header) are the two
//              roles no ANSI slot can hold — and **fewer** values: five ladder
//              keys around the pair belong to a derivation that was never
//              committed, so they are named as missing rather than invented.
//
//  Usage:
//    bun scripts/palette.ts                  # the frame and the projection
//    bun scripts/palette.ts --json           # the same rows, for a machine
//    bun scripts/palette.ts --gate           # defects only; exit 1 if any
//    bun scripts/palette.ts --emit ghostty   # a Ghostty theme, on stdout
//    bun scripts/palette.ts --emit herdr     # Herdr's theme JSON, on stdout
//    bun scripts/palette.ts --emit omarchy   # an Omarchy colors.toml, on stdout
import { GLASS, INK, UNPLACED, resolveFrame, frameProblems, frameText, type SlotRow } from "../src/frame";

/** The artifact's provenance line — the same sentence in every format, because
 *  a generated file that cannot say where it came from is a copy. */
const PROVENANCE = "generated: just palette --emit %s  ·  canonical: src/palettes/okuda-glass.json + okuda.json  ·  do not edit, regenerate";

/** Ghostty's theme file. The palette lines first, then the surface — the order
 *  the shipped corpus uses, so a diff against `just themes` is a diff of values
 *  and not of layout. */
export function emitGhostty(rows: SlotRow[]): string {
  const out: string[] = [`# okuda — the glass and its sixteen slots.`, `# ${PROVENANCE.replace("%s", "ghostty")}`];
  for (const r of rows) out.push(`palette = ${r.slot}=${r.hex}`);
  out.push(
    `background = ${GLASS.ground}`,
    `foreground = ${GLASS.ink}`,
    `cursor-color = ${GLASS.cursor}`,
    `cursor-text = ${GLASS.cursorText}`,
    `selection-background = ${GLASS.selection}`,
    `selection-foreground = ${GLASS.selectionInk}`,
  );
  return out.join("\n") + "\n";
}

/** Herdr's theme file. `HostTheme` (`scripts/herdr-theme.ts:34`) carries
 *  `background`, `foreground`, `cursor`, `selection`, `ansi` and nothing else —
 *  so `cursorText` and `selectionInk` have nowhere to land, which `herdrLosses`
 *  states rather than dropping silently. */
export function emitHerdr(rows: SlotRow[]): string {
  return (
    JSON.stringify(
      {
        background: GLASS.ground,
        foreground: GLASS.ink,
        cursor: GLASS.cursor,
        selection: GLASS.selection,
        ansi: rows.map((r) => r.hex),
      },
      null,
      2,
    ) + "\n"
  );
}

/** The keys Herdr's format cannot hold. Two, and they are the ones a theme file
 *  that predates cursor text does not have. */
export const herdrLosses = [
  "cursorText — Herdr's theme schema has no key for the cursor's own text",
  "selectionInk — Herdr carries `selection` only; the text over it inherits the foreground",
];

/** Omarchy's `colors.toml`. The identity half is ours — twelve of its keys are
 *  ink roles, and two of them (`accent`, `brown`) are exactly the roles the ANSI
 *  frame has no slot for. The other half is a ladder *around* the pair (four
 *  backgrounds, two foregrounds) that Omarchy's template supplies and our
 *  canonical does not hold: the derivation that produced them ran 2026-11-15 and
 *  was never committed (`machines/…/themes/okuda/colors.toml:29`). They are
 *  omitted and named, which is the difference between a derived theme and an
 *  invented one. */
export function emitOmarchy(rows: SlotRow[]): string {
  const out: string[] = [
    "# okuda — the fleet's ink on its own glass.",
    `# ${PROVENANCE.replace("%s", "omarchy")}`,
    "#",
    "# five keys are absent on purpose: dark_background, darker_background,",
    "# lighter_background, dark_foreground, light_foreground. They are the ladder",
    "# Omarchy's template steps around the pair, and the derivation that produced",
    "# them was never committed. Add them from the re-themer's own default rather",
    "# than from a number invented here.",
    `mode = "dark"`,
    "",
    `accent = "${INK.heading}"`,
    `selection = "${GLASS.selection}"`,
    `muted = "${INK.muted}"`,
    "",
    `background = "${GLASS.ground}"`,
    `foreground = "${GLASS.ink}"`,
    `bright_foreground = "${GLASS.ink}"`,
    "",
  ];
  const family: [string, string][] = [
    ["red", INK.alert],
    ["yellow", INK["state-todo"]],
    ["orange", INK["badge-bg"]],
    ["green", INK["state-ok"]],
    ["cyan", INK.link],
    ["blue", INK["diagram-border"]],
    ["magenta", INK["state-parked"]],
    ["brown", INK["table-header"]],
  ];
  for (const [k, v] of family) out.push(`${k} = "${v}"`);
  out.push("");
  const bright: [string, string][] = [
    ["bright_red", GLASS.brights.red],
    ["bright_yellow", INK["state-todo"]],
    ["bright_green", GLASS.brights.green],
    ["bright_cyan", GLASS.brights.cyan],
    ["bright_blue", GLASS.brights.blue],
    ["bright_magenta", GLASS.brights.magenta],
  ];
  for (const [k, v] of bright) out.push(`${k} = "${v}"`);
  return out.join("\n") + "\n";
}

/** The keys Omarchy's template expects that this silo cannot derive. Named as
 *  a list so the emitter and its test agree on the omission rather than on a
 *  count. */
export const omarchyMissing = [
  "dark_background",
  "darker_background",
  "lighter_background",
  "dark_foreground",
  "light_foreground",
];

const EMITTERS: Record<string, { emit: (rows: SlotRow[]) => string; losses: string[] }> = {
  ghostty: { emit: emitGhostty, losses: [] },
  herdr: { emit: emitHerdr, losses: herdrLosses },
  omarchy: { emit: emitOmarchy, losses: omarchyMissing.map((k) => `${k} — a ladder step the committed canonical does not hold`) },
};

const main = (args: string[]): number => {
  const rows = resolveFrame();
  const problems = frameProblems(rows);

  const emitAt = args.indexOf("--emit");
  if (emitAt >= 0) {
    const target = args[emitAt + 1];
    const chosen = target ? EMITTERS[target] : undefined;
    if (!chosen) {
      console.error(`palette: --emit takes ${Object.keys(EMITTERS).join(", ")} — got ${JSON.stringify(target ?? null)}`);
      return 2;
    }
    // A frame that fails its own gate is not emitted: the artifact would carry
    // a defect into a host that cannot report it back.
    if (problems.length) {
      for (const p of problems) console.error(`palette: ${p}`);
      console.error(`palette: refusing to emit ${target} from a frame that does not hold`);
      return 1;
    }
    process.stdout.write(chosen.emit(rows));
    if (chosen.losses.length) {
      console.error(`${target}: ${chosen.losses.length} key(s) the format cannot hold:`);
      for (const l of chosen.losses) console.error(`  ${l}`);
    }
    return 0;
  }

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
          unplaced: UNPLACED,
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

  return problems.length === 0 ? 0 : 1;
};

if (import.meta.main) process.exit(main(process.argv.slice(2)));
