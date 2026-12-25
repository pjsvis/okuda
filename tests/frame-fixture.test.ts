import { describe, expect, test } from "bun:test";
import { FRAME_BODY, TAIL_BODY, fixture } from "../scripts/frame-fixture";
import { headingLines } from "../src/frames";
import { contentHeight } from "../src/tui";

/**
 * The frame chord's dogfood fixture (td-3ee1a4). Two properties make it a
 * fixture rather than a document: **seven frames**, so six presses walk six
 * distinct headings, and **a tail longer than a glass**, so the last heading can
 * be raised to row 0 — without it the walk's tail clamps and the chord appears
 * to stop early, a lie about the feature told by the fixture's shape.
 */
describe("frame-fixture — the shape the dogfood's assertions rest on", () => {
  const src = fixture();
  const lines = src.split("\n");
  const headings = headingLines(lines.map((l) => `  ${l}`)); // the render's margin

  test("seven frames, numbered in order", () => {
    expect(headings).toHaveLength(7);
    headings.forEach((at, i) => expect(lines[at]!).toContain(`# Frame ${i + 1} `));
  });

  test("the last frame is taller than a glass — its heading can reach row 0", () => {
    // The glass the dogfood runs on: a 24-row terminal, whose content height is
    // rows − 2 (the separator and badge rows).
    const glass = contentHeight(24);
    expect(TAIL_BODY).toBeGreaterThan(glass);
    expect(lines.length - headings.at(-1)! - 1).toBeGreaterThan(glass);
  });

  test("every other frame fits one glass — so the walk lands unclamped until the tail", () => {
    const glass = contentHeight(24);
    for (let i = 0; i < headings.length - 1; i++) {
      expect(headings[i + 1]! - headings[i]!).toBeLessThan(glass);
    }
    expect(FRAME_BODY).toBeLessThan(glass);
  });

  test("deterministic — the same document every run", () => {
    expect(fixture()).toBe(fixture());
    expect(fixture(3).split("\n").filter((l) => l.startsWith("# "))).toHaveLength(3);
  });
});
