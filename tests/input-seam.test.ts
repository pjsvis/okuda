import { describe, expect, test } from "bun:test";
import { splitKeyEvents } from "../src/keygrammar";
import { advanceRunBuffer, bufferAfterPair, tapOf } from "../src/tui";

/**
 * The input seam (BRF-SEAM-AUDIT). The units were green — the lexer paired
 * `]]`, `decodeKey` mapped it, `snapFrame` jumped — and the feature was dead,
 * because two keypresses arrive as two reads and the lexer paired within one.
 * This drives the real lexer and the real run buffer EXACTLY as `applyKey`
 * does, across read boundaries, and asserts the motion fires.
 *
 * Digits are not exercised here — the numeric gestures are `gesture.test.ts`.
 * This is the seam the units never tested: the read boundary.
 */
const enc = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));

/** The motions a sequence of reads produces, reduced as applyKey reads them:
 *  lexer → tapOf → run buffer → pair → buffer class → motion. The latch rule
 *  is `bufferAfterPair`, not a copy of it — a model that re-implements the
 *  rule it is testing can agree with itself and be wrong. */
function motions(reads: string[]): string[] {
  const out: string[] = [];
  let buffer: ReturnType<typeof advanceRunBuffer>["buffer"] = null;
  for (const r of reads) {
    for (const ev of splitKeyEvents(enc(r))) {
      const { buffer: next, pair } = advanceRunBuffer(buffer, tapOf(ev));
      buffer = next;
      if (pair === null) continue;
      buffer = bufferAfterPair(pair, buffer);
      if (pair === "]]") out.push("frame-down");
      else if (pair === "[[") out.push("frame-up");
    }
  }
  return out;
}

describe("input seam — a two-tap run spans reads (BRF-SEAM-AUDIT)", () => {
  test("]] across two reads fires frame-down — the reported bug", () => {
    expect(motions(["]", "]"])).toEqual(["frame-down"]);
  });

  test("[[ across two reads fires frame-up", () => {
    expect(motions(["[", "["])).toEqual(["frame-up"]);
  });

  test("]] in one read fires too — the run buffer needs no lexer fast-path", () => {
    expect(motions(["]]"])).toEqual(["frame-down"]);
  });

  test("a mixed bracket pair fires nothing", () => {
    expect(motions(["]", "["])).toEqual([]);
    expect(motions(["[", "]"])).toEqual([]);
  });

  test("a held bracket STEPS, it does not go deaf — the motion clears the latch", () => {
    // td-54de68: the pair fired once and every further tap was swallowed,
    // because a motion was parked in the one-shot slot for looking like a
    // digit. Six presses of `]]` are three frame-downs, not one.
    expect(motions(["]", "]", "]", "]", "]", "]"])).toEqual([
      "frame-down",
      "frame-down",
      "frame-down",
    ]);
  });

  test("digits keep the latch — a held 9 fires one clone, not a spray (the rule the latch was built for)", () => {
    let buffer: ReturnType<typeof advanceRunBuffer>["buffer"] = null;
    const pairs: string[] = [];
    for (const d of ["9", "9", "9", "9", "9"]) {
      const step = advanceRunBuffer(buffer, d);
      buffer = step.buffer;
      if (step.pair !== null) {
        pairs.push(step.pair);
        buffer = bufferAfterPair(step.pair, buffer);
      }
    }
    expect(pairs).toEqual(["99"]); // one pair, and the tail swallowed
  });

  test("a motion between taps aborts the run", () => {
    // `]` held, then `j` (a non-tap) aborts it, then `]` starts fresh: no pair.
    expect(motions(["]", "j", "]"])).toEqual([]);
  });
});
