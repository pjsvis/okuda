#!/usr/bin/env bun
/**
 * frame-fixture.ts — the frame chord's dogfood fixture (td-3ee1a4).
 *
 * Seven frames, each a heading and a short body, generated rather than
 * borrowed. A dogfood that drives a document the silo edits is a dogfood
 * that breaks for reasons that are not the feature's: the sibling probe
 * (td-da95d2) died on a brief the archive had moved, and `]]` was only ever
 * visible from a real terminal. So the fixture is owned here — deterministic,
 * never registered, never a brief, and regenerated per run.
 *
 * **Why the last frame is long.** A frame cannot be raised to the top of the
 * glass unless there is a full glass of document below its heading, so the
 * tail carries more lines than any viewport the dogfood runs on (24 > 22).
 * Without it the last presses clamp and the walk appears to stop early, which
 * is a lie about the chord told by the fixture's shape.
 *
 * Usage:
 *   bun scripts/frame-fixture.ts            # markdown to stdout
 *   just dogfood-frame                      # generate, then drive the chord
 */

/** Body lines in a short frame: enough to look like a frame, far short of a
 *  glass, so header-to-header landings are unclamped. */
export const FRAME_BODY = 4;
/** Body lines in the last frame — more than a 22-row glass, so the final
 *  heading can be raised to row 0. */
export const TAIL_BODY = 24;

/** The fixture document. Pure: the labels are derived from the index, so the
 *  dogfood can predict every landing without parsing line numbers. */
export function fixture(frames = 7): string {
  const out: string[] = [];
  for (let f = 1; f <= frames; f++) {
    out.push(`# Frame ${f} — the heading the jump looks for`, "");
    const body = f === frames ? TAIL_BODY : FRAME_BODY;
    for (let b = 1; b <= body; b++) out.push(`Body line ${b} of frame ${f}, unmistakable in a probe.`);
    out.push("");
  }
  return out.join("\n");
}

if (import.meta.main) {
  console.log(fixture());
}
