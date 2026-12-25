import { describe, expect, test } from "bun:test";
import { splitKeyEvents } from "../src/keygrammar";
import { advanceRunBuffer, bufferAfterPair, contentHeight, tapOf, viewport, type RunBuffer } from "../src/tui";
import { headingLines, snapFrame } from "../src/frames";

/**
 * The journey (td-3392f0): `]]` as a READER uses it — not "the chord fires",
 * but "the chord walks an outline". Coverage was unit-level either side of the
 * seam: `frames.test.ts` walks `snapFrame`'s arithmetic and `input-seam.test.ts`
 * crosses one read boundary. This chains the whole path —
 * `splitKeyEvents` → `tapOf` → `advanceRunBuffer` → `bufferAfterPair` →
 * `snapFrame` — over a synthetic document, because a traversal is the thing a
 * reader dogfoods and the thing a latch can break without any unit noticing.
 *
 * **Why the scan is the right instrument, measured** (the repo's own
 * fence-aware scanner, `src/heading.ts`, over 664 living documents): median 8
 * headings, p90 13, max 40; presses to reach the last heading — median 7, p90
 * 12; only 10 of 664 documents carry more than 20 headings; and the outline is
 * nearly flat (h1 12%, h2 75%, h3 12%), so depth-aware stepping buys nothing.
 * A heading picker would be a larger instrument than the job.
 *
 * **The revisit trigger, stated as a cost:** a scan that costs more presses
 * than a page costs scrolls has stopped being a scan. At ~7 presses median
 * against a document of 8 frames the scan wins; the numbers above are what the
 * claim is measured against, so re-measure them before believing it again.
 *
 * **The boundary the clamp draws, found here:** "row 0 is a heading" holds for
 * every landing the scroll can actually reach, and fails at the tail — the last
 * frames cannot be raised to the top, because there is no document below them
 * to fill the glass. That is `viewport`'s clamp, not a defect, and the honest
 * assertion at the tail is that the heading is *on the glass*, not at its top.
 */

// The glass this journey is read on: a 24-row pane. Derived, not typed —
// the chrome took a row on 2026-12-25 (the top margin) and the walk did not change.
const HEIGHT = contentHeight(24);

/** A synthetic outline: `sections` frames, each a heading and six body lines.
 *  8 rendered lines per frame, h1/h2/h3 mixed at the corpus's proportions —
 *  a flat outline, which is what the corpus actually holds. */
function outline(sections: number): string[] {
  const lines: string[] = [];
  for (let s = 0; s < sections; s++) {
    const depth = s % 8 === 0 ? 1 : s % 8 === 7 ? 3 : 2; // 12% h1, 75% h2, 12% h3
    lines.push(`  ${"#".repeat(depth)} Section ${s} — the heading`);
    for (let b = 0; b < 6; b++) lines.push(`  body ${s}.${b}`);
    lines.push("");
  }
  return lines;
}

const enc = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));

/** Drive the real pipeline exactly as `applyKey` does, and return where the
 *  reader ends up. `reads` are stdin reads: one keypress each is the terminal's
 *  contract, `"]]"` is the paste-within-one-read case. */
function walk(reads: string[], lines: string[], from = 0): number {
  const h = headingLines(lines);
  const { maxScroll } = viewport(lines, 0, HEIGHT);
  let scroll = from;
  let buffer: RunBuffer = null;
  for (const read of reads) {
    for (const ev of splitKeyEvents(enc(read))) {
      const { buffer: next, pair } = advanceRunBuffer(buffer, tapOf(ev));
      buffer = next;
      if (pair === null) continue;
      buffer = bufferAfterPair(pair, buffer); // the caller's rule, not a copy
      if (pair === "]]") scroll = snapFrame(h, lines.length, scroll, 1);
      else if (pair === "[[") scroll = snapFrame(h, lines.length, scroll, -1);
      // applyKey clamps per key, not per journey: a clamped landing is then
      // the next motion's starting frame, which is what makes the retrace from
      // the tail behave the way the reader sees it.
      scroll = Math.min(Math.max(0, scroll), maxScroll);
    }
  }
  return scroll;
}

/** `n` presses of the chord, each keypress its own read — the terminal's
 *  tempo, which is the arrangement the latch broke on. */
const presses = (n: number, chord = "]]"): string[] =>
  Array.from({ length: n }).flatMap(() => [chord[0]!, chord[1]!]);

describe("frames — the journey: ]] walks an outline", () => {
  const doc = outline(10);
  const h = headingLines(doc);

  test("the fixture is an outline: ten headings, one per frame", () => {
    expect(h).toEqual([0, 8, 16, 24, 32, 40, 48, 56, 64, 72]);
  });

  test("six presses land on the sixth frame — the chord walks, it does not fire once", () => {
    // The reported defect in one line: before the latch fix, press 2 onwards
    // painted nothing and the reader sat on frame 1.
    for (let k = 1; k <= 6; k++) {
      expect(walk(presses(k), doc)).toBe(h[k]!);
    }
  });

  test("row 0 of the viewport is a heading row — the property the scan consumes", () => {
    for (let k = 1; k <= 6; k++) {
      const scroll = walk(presses(k), doc);
      const { visible, scroll: landed } = viewport(doc, scroll, HEIGHT);
      expect(landed).toBe(scroll); // unclamped: the landing is a real landing
      expect(headingLines(visible)).toContain(0); // the heading is at the top
    }
  });

  test("the tail clamps — a heading cannot be raised above the document's end", () => {
    // Named rather than papered over: at the last frames the clamp wins, and
    // the honest assertion becomes "the heading is on the glass", not "at the
    // top of it".
    const { maxScroll } = viewport(doc, 0, HEIGHT);
    expect(h.at(-1)!).toBeGreaterThan(maxScroll);
    const tail = walk(presses(9), doc);
    expect(tail).toBe(maxScroll);
    const { visible } = viewport(doc, tail, HEIGHT);
    expect(visible.some((l) => headingLines([l]).length === 1)).toBe(true);
  });
  test("one read or two, the landing is the same — the run spans reads, and does not need to", () => {
    // A paste (or a fast repeat) delivering "]]" inside one read resolves on
    // the same tap, so the read boundary must not change the journey.
    expect(walk(["]", "]", "]", "]"], doc)).toBe(walk(["]]", "]]"], doc));
  });
});

describe("frames — the journey back: [[ retraces it", () => {
  const doc = outline(10);
  const h = headingLines(doc);

  test("from a landing you are AT a header, so [[ steps exactly one frame back", () => {
    const landed = walk(presses(6), doc); // h[6] = 48
    expect(landed).toBe(h[6]!);
    for (let k = 5; k >= 1; k--) {
      const back = walk(presses(6 - k, "[["), doc, landed);
      expect(back).toBe(h[k]!);
    }
  });

  test("from a clamped landing the first [[ raises the current frame's header", () => {
    // snapFrame's -1 ergonomic: inside a frame, the first step is to its
    // header, because the reader is standing in it. Observable, so pinned —
    // the pty dogfood prints exactly this.
    const { maxScroll } = viewport(doc, 0, HEIGHT);
    const tail = walk(presses(9), doc); // clamped to maxScroll, inside frame 7
    expect(tail).toBe(maxScroll);
    expect(walk(presses(1, "[["), doc, tail)).toBe(h[7]!); // 56 — the header
    expect(walk(presses(2, "[["), doc, tail)).toBe(h[6]!); // 48 — one frame back
  });

  test("the two chords alternate without losing a run — the latch is not the reader's problem", () => {
    // The pre-fix signature: after `]]` the buffer was spent on `]`, so only a
    // DIFFERENT tap could start a fresh run and alternation was the one
    // repeatable pattern. Both chords now clear the buffer, so stepping is
    // free in either direction.
    expect(walk(["]", "]", "[", "["], doc)).toBe(h[0]!); // one frame down, one back
    expect(walk(["]", "]", "[", "[", "]", "]"], doc)).toBe(h[1]!); // and forward again
  });
});
