#!/usr/bin/env bun
/**
 * probe-paint.ts — can this host PAINT a cell? The other half of `probe-osc`.
 *
 * `probe-osc` asks the host what its defaults are. It cannot tell you whether the
 * host honours a colour *on a cell*, and the two capabilities are unrelated: a
 * terminal may answer `OSC 11;?` in a millisecond and still drop a 24-bit
 * background. That gap was found the hard way — the heading badge is
 * `bg = fg = heading` on purpose (`src/render.ts:1272`, the LCARS tab), and on Rex
 * the `#` showed through as a dark glyph while on Herdr it was blue on blue. The
 * two panes were painting *the same bytes*; one host was not painting the cell.
 *
 * **There is no read-back for a pixel.** A terminal will tell you its defaults and
 * then say nothing about what it drew, so this probe cannot measure — it draws a
 * known thing and asks the person looking. That is a weaker instrument than
 * `probe-osc` and it is labelled as such: the verdict in the receipt is
 * *reported*, never measured.
 *
 * Each test is drawn alone, in a fixed place, with the expected appearance in
 * words. One keystroke answers it: `y` as described, `n` as described but wrong,
 * `s` for no answer (it counts as unknown, never as a pass).
 *
 * **Two corrections the first receipt (Rex, 2026-12-30) forced.** The 256- and
 * 16-colour rows said "a BLUE block" — but those depths are the *host's* palette,
 * which a theme is free to remap, so "not blue" is not "not painted". They now ask
 * about *placement* ("a solid block of some colour"), which is the capability under
 * test, and leave the colour's identity to the depths that spell it exactly. And a
 * sixth test exists because that receipt was self-contradictory: 24-bit
 * backgrounds with a contrasting glyph painted, while `bg = fg` did not. That
 * isolates the property the badge actually relies on — **a glyph of the same
 * colour as its background disappears** — which is a compositing assumption, not a
 * paint.
 *
 * Usage:
 *   bun scripts/probe-paint.ts            # draw, ask, print the receipt
 *   bun scripts/probe-paint.ts --json     # the receipt alone (after asking)
 *   bun scripts/probe-paint.ts --repro    # two printf lines for a bug report
 *                                         # (works in a pipe: it is text, not a test)
 *
 * Read-only in the sense that matters: it writes no OSC default and no file. The
 * only state it touches is raw mode, restored on every path including a signal.
 */

import { hostFacts } from "../src/surface-plan";

/** One cell test: the bytes, what it should look like, and why it matters. */
export interface CellTest {
  id: string;
  /** What to look at, in one line — the question the operator answers. */
  ask: string;
  /** What a host that paints correctly shows. */
  expect: string;
  /** What a failure means for this renderer. */
  means: string;
  /** The bytes. Pure — no environment, no clock. */
  bytes: string;
  /** A test whose failure is *not* a defect of the host but a fact about its
   *  environment (compositing), so the receipt does not call it broken. */
  soft?: boolean;
}

const R = "\x1b[0m";
const fg24 = (r: number, g: number, b: number): string => `\x1b[38;2;${r};${g};${b}m`;
const bg24 = (r: number, g: number, b: number): string => `\x1b[48;2;${r};${g};${b}m`;
const fg256 = (n: number): string => `\x1b[38;5;${n}m`;
const bg256 = (n: number): string => `\x1b[48;5;${n}m`;

/** The tests, in the order a diagnosis wants them: the exact pattern this
 *  renderer depends on first, then the bit-depth controls that name the limit,
 *  then the compositing question. Pure. */
export function cellTests(): CellTest[] {
  const blue = "#99ccff";
  const [br, bg_, bb] = [0x99, 0xcc, 0xff];
  return [
    {
      id: "badge-24bit",
      ask: "a solid blue bar, no visible # marks inside it",
      expect: "solid — bg and fg identical, the glyph disappears",
      means: "the heading badge paints (this is the pattern src/render.ts:1272 emits)",
      bytes: `${bg24(br, bg_, bb)}${fg24(br, bg_, bb)}####${R}`,
    },
    {
      id: "glyph-vanish",
      ask: "are the two blocks IDENTICAL — no marks in the left one",
      expect: "identical: a glyph painted in its own background colour is invisible",
      means: "the badge's real assumption — marks mean the host is rewriting the text colour (a contrast floor, e.g. Rex's `Improve text contrast`), and no bg=fg badge can be flat while it is on",
      bytes: `${bg24(br, bg_, bb)}${fg24(br, bg_, bb)}####${R}${bg24(br, bg_, bb)}      ${R}`,
    },
    {
      id: "bg-24bit",
      ask: "WHITE text on a BLUE block",
      expect: "blue block, white words",
      means: "24-bit cell backgrounds — the drop that turns a badge into a dark glyph",
      bytes: `${bg24(0, 0, 255)}${fg24(255, 255, 255)}  PAINT  ${R}`,
    },
    {
      id: "bg-256",
      ask: "a solid block of SOME colour, with legible text on it (the 256-colour spelling)",
      expect: "any solid block — this depth is the host's palette, so the colour is not the test",
      means: "256-colour cell backgrounds — if this works and 24-bit does not, the limit is bit depth",
      bytes: `${bg256(21)}${fg256(231)}  PAINT  ${R}`,
    },
    {
      id: "bg-16",
      ask: "a solid block of SOME colour, with legible text on it (the 16-colour spelling)",
      expect: "any solid block — same reason: the sixteen slots belong to the host",
      means: "16-colour cell backgrounds — if only this works, the host is in a legacy colour mode",
      bytes: `\x1b[41m\x1b[97m  PAINT  ${R}`,
    },
    {
      id: "composite",
      ask: "does block A match block B, or block C?",
      expect: "A (#010203) matches B; C is the same colour at 50% over white",
      means: "a compositing window (background-opacity) moves every 'solid' colour — soft, not broken",
      soft: true,
      bytes: `${bg24(1, 2, 3)}  A  ${R}   ${bg24(1, 2, 3)}  B  ${R}   ${bg24(0x81, 0x82, 0x83)}  C  ${R}`,
    },
  ];
}

/** **The portable reproduction** — the same bytes the probe draws, in a form a
 *  bug report can carry: two `printf` lines, no repo, no dependency, no prompt.
 *
 *  This exists because the probe is the wrong shape to send upstream: 213 lines,
 *  an import, a tty gate and five questions to establish one fact. What a
 *  maintainer needs is the two blocks and a sentence — and the bytes must be the
 *  probe's own, or the reproduction drifts from the thing it reproduces. Pure, so
 *  a test can hold it against `cellTests()`. */
export function reproScript(tests: CellTest[] = cellTests()): string[] {
  const vanish = tests.find((t) => t.id === "glyph-vanish")!;
  const control = tests.find((t) => t.id === "bg-24bit")!;
  // printf-safe: ESC becomes \033, and the bytes carry no quote, backslash or %.
  const sh = (bytes: string): string => bytes.replace(/\x1b/g, "\\033");
  return [
    "# the badge pattern: fg = bg, so the glyphs should vanish into the bar",
    "# the two blocks should look IDENTICAL",
    `printf '${sh(vanish.bytes)}\\n'`,
    "",
    "# the control: a 24-bit background that DOES paint, with a contrasting glyph",
    `printf '${sh(control.bytes)}\\n'`,
  ];
}

/** The receipt: one line per test and a conclusion that names the first
 *  capability missing rather than a score. Pure — verdicts are the operator's. */
export function paintReceipt(
  host: Record<string, string | undefined>,
  verdicts: { test: CellTest; seen: "yes" | "no" | "unknown" }[],
): string[] {
  const lines: string[] = [];
  lines.push(`paint probe — ${host.TERM ?? "?"} · ${host.COLORTERM ?? "no COLORTERM"} · ${host.TERM_PROGRAM ?? "?"}`);
  lines.push("  reported by the operator, not measured — a terminal answers queries and says nothing about its pixels");
  for (const { test, seen } of verdicts) {
    const mark = seen === "yes" ? "ok  " : seen === "no" ? "NO  " : "?   ";
    lines.push(`  ${mark} ${test.id.padEnd(11)} ${test.means}`);
  }
  // **The verdict is a sentence about which capability failed, not a score.**
  // Rex, 2026-12-30, made the difference visible: every background depth painted
  // and the window did not composite, but a glyph in its own colour still showed —
  // and the old one-line verdict called that host "NOT PAINTABLE", which its own
  // rows contradicted. A summary that misreports the instruments under it is the
  // failure this file exists to avoid.
  const BACKGROUNDS = ["bg-24bit", "bg-256", "bg-16"];
  const badBg = verdicts.find((v) => BACKGROUNDS.includes(v.test.id) && v.seen === "no");
  const badBadge = verdicts.find((v) => (v.test.id === "badge-24bit" || v.test.id === "glyph-vanish") && v.seen === "no");
  const composite = verdicts.find((v) => v.test.soft && v.seen === "no");
  const unknown = verdicts.some((v) => v.seen === "unknown");
  lines.push("");
  if (badBg) lines.push(`verdict: NOT PAINTABLE at ${badBg.test.id} — backgrounds themselves do not take here`);
  else if (badBadge && verdicts.some((v) => BACKGROUNDS.includes(v.test.id) && v.seen === "yes"))
    lines.push(
      "verdict: PAINTS, but does not hide a glyph in its own colour — bg = fg badges show marks. " +
        "Look for a contrast setting in the host first (Rex: Improve text contrast, DEPENDENCIES.md): " +
        "a floor that rewrites text colour explains this, and text alpha does not need to.",
    );
  else if (badBadge) lines.push(`verdict: badge pattern fails at ${badBadge.test.id}, and no background depth passed to compare against`);
  else if (!unknown) lines.push("verdict: PAINTABLE — the badge pattern, all three depths");
  if (unknown) lines.push("verdict: INCOMPLETE — an unanswered test is not a pass");
  if (composite) lines.push("note: the window composites — a 'solid' colour is not solid there (soft, not broken)");
  return lines;
}

/** One keystroke. Owes the terminal raw mode back on every path. */
async function ask(): Promise<"yes" | "no" | "unknown"> {
  process.stdin.setRawMode?.(true);
  process.stdin.resume();
  const answer = await new Promise<string>((resolve) => {
    const on = (d: Uint8Array | string): void => {
      process.stdin.off("data", on);
      resolve(typeof d === "string" ? d : new TextDecoder().decode(d));
    };
    process.stdin.on("data", on);
  });
  process.stdin.setRawMode?.(false);
  process.stdin.pause?.();
  const ch = answer.toLowerCase()[0];
  return ch === "y" ? "yes" : ch === "n" ? "no" : "unknown";
}

if (import.meta.main) {
  const json = process.argv.includes("--json");
  // **Before the tty gate**: a reproduction is text for a bug report, and the
  // person assembling one is usually not standing in the failing pane.
  if (process.argv.includes("--repro")) {
    console.log(reproScript().join("\n"));
    process.exit(0);
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    process.stderr.write(
      "probe-paint: not a tty — there is nothing to paint on.\n  Run this in the pane whose cells you want to see. A pipe has no pixels.\n",
    );
    process.exit(2);
  }

  const restore = (): void => {
    process.stdin.setRawMode?.(false);
    process.stdout.write(`${R}\x1b[?25h\n`);
  };
  process.once("SIGINT", () => {
    restore();
    process.exit(130);
  });
  process.once("SIGTERM", () => {
    restore();
    process.exit(130);
  });

  const verdicts: { test: CellTest; seen: "yes" | "no" | "unknown" }[] = [];
  process.stdout.write("\x1b[?25l");
  try {
    for (const test of cellTests()) {
      process.stdout.write(`\n\n  ${test.bytes}\n\n`);
      process.stdout.write(`  ${test.id}: ${test.ask}\n`);
      process.stdout.write(`  expected: ${test.expect}\n`);
      process.stdout.write("  [y] as described   [n] not as described   [s] no answer  ");
      const seen = await ask();
      verdicts.push({ test, seen });
      process.stdout.write(`\n  → ${seen}\n`);
    }
  } finally {
    restore();
  }

  const lines = paintReceipt(hostFacts() as Record<string, string | undefined>, verdicts);
  if (json) console.log(JSON.stringify({ host: hostFacts(), verdicts: verdicts.map((v) => ({ id: v.test.id, seen: v.seen })), receipt: lines }, null, 2));
  else console.log(`\n${lines.join("\n")}\n`);
  process.exit(0);
}
