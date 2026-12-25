import { describe, expect, test } from "bun:test";
import {
  PAIR_SHAPE,
  RE_PAIR,
  luminance,
  oklchL,
  pairLine,
  pairLines,
  pairReceipt,
  pairSpec,
  parsePair,
  ratio,
} from "../src/pair";
import * as contrast from "../scripts/contrast";
import { displayWidth } from "../src/width";

const ESC = "\x1b";
const G = (hex: string) => {
  const s = hex.replace("#", "");
  return `${ESC}[48;2;${parseInt(s.slice(0, 2), 16)};${parseInt(s.slice(2, 4), 16)};${parseInt(s.slice(4, 6), 16)}m`;
};
const I = (hex: string) => G(hex).replace("[48;2;", "[38;2;");

const pair = { bg: "#221f1c", fg: "#d6cfc4" };

describe("pair — the measurement has one home (BRF-LAUNCH-CONTRACT phase 1)", () => {
  test("contrast.ts re-exports the same functions, not copies of them", () => {
    // Identity, not equality: a copy would pass a numeric comparison and drift
    // the day either side was edited. The ladder's numbers are the referee.
    expect(contrast.ratio).toBe(ratio);
    expect(contrast.luminance).toBe(luminance);
    expect(contrast.oklchL).toBe(oklchL);
  });

  test("the two measures keep their published numbers", () => {
    expect(ratio("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(ratio("#282c34", "#282c34")).toBeCloseTo(1, 5);
    expect(oklchL("#000000")).toBeCloseTo(0, 3);
    expect(oklchL("#ffffff")).toBeCloseTo(1, 3);
  });
});

describe("pair — the spelling is the whole grammar", () => {
  test("the accepted shape parses and round-trips", () => {
    const p = parsePair("#282c34/#ffffff");
    expect(p).toEqual({ bg: "#282c34", fg: "#ffffff" });
    expect(pairSpec(p!)).toBe("#282c34/#ffffff");
    expect(RE_PAIR.test(pairSpec(p!))).toBe(true);
  });

  test("uppercase is the same colour — the parse keeps what was typed", () => {
    expect(parsePair("#282C34/#FFFFFF")).toEqual({ bg: "#282C34", fg: "#FFFFFF" });
  });

  test("fail-closed: every near miss is null, because a pair half-understood is a ground nobody asked for", () => {
    for (const bad of [
      "#282c34ffffff", // no separator
      "#282c34/#ffffff/", // trailing separator
      "282c34/ffffff", // no hashes
      "#282c/##fff", // shorthand hex
      "#282c34 / #ffffff", // spaces
      "#282c34/", // absent ink
      "/#ffffff", // absent ground
      "merino-dark", // a theme name
      "", // nothing
      "#282c34/#ffff", // five digits
    ]) {
      expect(parsePair(bad)).toBeNull();
    }
  });

  test("the refusal can name what it accepts", () => {
    expect(PAIR_SHAPE).toBe("#rrggbb/#rrggbb");
  });
});

describe("pair — the line the ground is painted on", () => {
  test("one line carries the ground and the ink, and closes itself", () => {
    const out = pairLine("hello", pair, 10);
    expect(out.startsWith(G(pair.bg) + I(pair.fg))).toBe(true);
    expect(out.endsWith(`${ESC}[0m`)).toBe(true);
    expect(displayWidth(out)).toBe(10); // padded with the ground, not with a gap
  });

  test("every internal reset re-applies the pair — a role span ends with one", () => {
    // The reset invariant fgp-card pinned (`tests/fgp-card.test.ts`): a reset
    // clears the background too, so one prefix per line would leave the rest of
    // the line on the glass's own ground.
    const line = `${ESC}[38;2;1;2;3mcode${ESC}[0m then ${ESC}[1mbold${ESC}[0m`;
    const out = pairLine(line, pair, 40);
    const segments = out.split(`${ESC}[0m`);
    for (const seg of segments.slice(1, -1)) expect(seg.startsWith(G(pair.bg))).toBe(true);
  });

  test("a wide glyph pads by its cells, not its code units", () => {
    // `displayWidth` is the width authority; a count of characters would leave a
    // patch short by one cell for every CJK glyph or emoji on the line.
    expect(displayWidth(pairLine("日本語", pair, 20))).toBe(20);
  });

  test("a document is painted in order, line for line", () => {
    const out = pairLines(["a", "b"], pair, 4).map((l) => l.replace(/\x1b\[[0-9;]*m/g, "").trim());
    expect(out).toEqual(["a", "b"]);
  });

  test("the receipt states the declaration and the ink's ratio — one derivation", () => {
    expect(pairReceipt(pair)).toBe(`#221f1c/#d6cfc4 · ink ${ratio(pair.fg, pair.bg).toFixed(1)}:1`);
  });
});
