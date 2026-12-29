/**
 * pair.ts — the figure-ground pair: how it is measured, how it is spelled, and
 * how it is painted. One home for the arithmetic the ladder, the card and the
 * override all read (BRF-LAUNCH-CONTRACT phase 1).
 *
 * **Why the measurement is not in the script that prints it.** `just surface`,
 * `just contrast` and `just lightcard` quote these numbers in prose, and the
 * card paints them beside a picture; a second copy would be a second
 * derivation, and the day the two disagreed the document would be quoting a
 * number the picture had already left. `scripts/contrast.ts` re-exports every
 * symbol here for its callers, so the ladder's own numbers cannot fork from the
 * ones a command line produces.
 *
 * **Two measures, and neither replaces the other.** `ratio` is WCAG 2.0 — the
 * shared currency, checkable against any tool. `oklchL` is perceptual lightness
 * — the axis halation actually follows, and the reason two pairs with the same
 * ratio can read differently. A ratio is a poor proxy for halation; L is not.
 * Read both.
 *
 * **The pair is a declaration, not a theme.** `#bg/#fg` is two hexes and
 * nothing else: no fonts, no ANSI slots, no persistence. It overrides the glass
 * for one process (the comparison override, `ADR-PAIR-HAS-A-HOME-092` says the
 * operating control lives in the host's theme slot instead), and it dies with
 * the process, which is the point.
 *
 * Pure — no IO, no env, no clock.
 */

import { bg as bgSgr, fg as fgSgr } from "./palette";
import { displayWidth } from "./width";

/** A declared figure-ground pair, both six-digit hexes. */
export interface Pair {
  bg: string;
  fg: string;
}

/** The one accepted spelling, and it is the whole grammar: two 6-digit hexes
 *  joined by `/`. No names, no alpha, no shorthand — a pair that needs a legend
 *  is not a declaration a reader can type from a document. */
export const RE_PAIR = /^#[0-9a-fA-F]{6}\/#[0-9a-fA-F]{6}$/;

/** The shape `parsePair` accepts, stated once for the refusal to name. */
export const PAIR_SHAPE = "#rrggbb/#rrggbb";

/** Parse a pair declaration. Fail-closed: anything but the accepted shape is
 *  `null`, and the caller names `PAIR_SHAPE` — a pair half-understood is a
 *  ground the reader did not ask for. Pure. */
export function parsePair(spec: string): Pair | null {
  if (!RE_PAIR.test(spec)) return null;
  const [bg, fg] = spec.split("/") as [string, string];
  return { bg, fg };
}

/** The pair's canonical spelling — the inverse of `parsePair`, so a parsed
 *  pair round-trips (and a receipt cannot drift from its parse). Pure. */
export function pairSpec(pair: Pair): string {
  return `${pair.bg}/${pair.fg}`;
}

const hex2rgb = (h: string): [number, number, number] => {
  const s = h.replace("#", "");
  return [
    parseInt(s.slice(0, 2), 16),
    parseInt(s.slice(2, 4), 16),
    parseInt(s.slice(4, 6), 16),
  ];
};

/** The floor a role must clear against the ground. **3:1**, and it is a chosen
 *  constant rather than a derived one: it is the accessible minimum for
 *  non-text marks, and below it a structural mark stops being distinguishable
 *  from the ground at a glance — which is the whole job of `muted` (rules,
 *  table pipes) and of the state glyphs. Named so a future reader can argue with
 *  the number instead of hunting a literal.
 *
 *  It lives here rather than in `scripts/contrast.ts` because the frame's
 *  projection (`src/frame.ts`) gates ANSI slots on it, and a `src/` module that
 *  imported a script would drag a CLI's `main` in with its arithmetic.
 *  `scripts/contrast.ts` re-exports it, so every existing caller is unchanged. */
export const FLOOR = 3;

/** Linear-light relative luminance, WCAG 2.0. */
const lin = (c: number): number => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

export const luminance = (hex: string): number => {
  const [r, g, b] = hex2rgb(hex).map(lin) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG 2.0 contrast ratio, 1–21. Order-free. */
export const ratio = (a: string, b: string): number => {
  const ya = luminance(a);
  const yb = luminance(b);
  const [hi, lo] = ya > yb ? [ya, yb] : [yb, ya];
  return (hi + 0.05) / (lo + 0.05);
};

/** OKLCH lightness (the L of `oklch(L C H)`), via sRGB → linear → LMS → Lab. */
export interface Oklch {
  /** Perceptual lightness, 0–1. */
  L: number;
  /** Chroma. Below about 0.002 the colour is achromatic, and its hue is noise. */
  C: number;
  /** Hue angle in degrees, 0–360. Meaningless when `C` is noise. */
  h: number;
}

/** The whole triple, via sRGB → linear → LMS → Lab → LCh. `L` alone is the
 *  comfort axis; `h` is the character (warm grounds ~67°, cool ~264°) and `C`
 *  is why the warm grounds read soft — they carry a third of the chroma. */
export const oklch = (hex: string): Oklch => {
  const [r, g, b] = hex2rgb(hex).map(lin) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = (Math.atan2(B, A) * 180) / Math.PI;
  return { L, C: Math.hypot(A, B), h: h < 0 ? h + 360 : h };
};

/** OKLCH lightness, the axis every caller wanted. Pure. */
export const oklchL = (hex: string): number => oklch(hex).L;

const RESET = "\x1b[0m";

/**
 * One rendered line, painted on the pair.
 *
 * **The reset invariant** (`scripts/fgp-card.ts:83`, pinned by
 * `tests/fgp-card.test.ts`): a role span ends with `\x1b[0m`, and a reset clears
 * the background with the foreground. One prefix per line therefore leaves the
 * rest of that line on the glass's own ground — a card (or an override) lying
 * about half its patch. So the ground and the ink are re-applied after **every**
 * internal reset, and the line closes with its own reset so it cannot leak into
 * the chrome.
 *
 * `width` pads with the ground rather than spaces, so a short line does not end
 * the patch early. Pure.
 */
export function pairLine(line: string, pair: Pair, width: number): string {
  const g = bgSgr(pair.bg);
  const i = fgSgr(pair.fg);
  const body = line.replaceAll(RESET, `${RESET}${g}${i}`);
  const pad = Math.max(0, width - displayWidth(line));
  return `${g}${i}${body}${" ".repeat(pad)}${RESET}`;
}

/** A whole document on the pair — one line at a time, in order. Pure. */
export function pairLines(lines: string[], pair: Pair, width: number): string[] {
  return lines.map((l) => pairLine(l, pair, width));
}

/** A rendered document, painted. The renderer ends with a newline; that empty
 *  tail is a terminator, not a line, and painting it would append a ground-only
 *  row the document does not have. Pure. */
export function paintDocument(rendered: string, pair: Pair, width: number): string {
  const terminated = rendered.endsWith("\n");
  const lines = (terminated ? rendered.slice(0, -1) : rendered).split("\n");
  const painted = pairLines(lines, pair, width).join("\n");
  return terminated ? painted + "\n" : painted;
}

/** The receipt: what was declared, and the two numbers that make it
 *  checkable. Shown only when a pair is declared — an undeclared run owes the
 *  reader nothing (`pairSpec` + `ratio` here, so the receipt cannot disagree
 *  with the measurement). Pure. */
export function pairReceipt(pair: Pair): string {
  return `${pairSpec(pair)} · ink ${ratio(pair.fg, pair.bg).toFixed(1)}:1`;
}
