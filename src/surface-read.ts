/**
 * surface-read.ts — the ask, with its ports injected.
 *
 * `src/surface-plan.ts` is the tenancy *as bytes* and is pure: the reply is an
 * argument, so a plan cannot be built for a host that never answered. This module
 * is the other side of that seam — it writes the questions and collects what
 * comes back — and it takes its IO as two functions so the whole thing is
 * testable without a pty, and asserts nothing about `process` at import time.
 *
 * Three rules, each one a terminal already taught:
 *
 *  1. **Read until the terminator, not until a timer.** A reply that arrives 2ms
 *     after the window is still consumed here, because a late reply that is left
 *     in the queue becomes *phantom keystrokes* in the TUI's key loop — `ESC ]`
 *     decoded as an escape and its tail as a command. The wait is bounded by
 *     rounds and by a byte cap, which is what keeps a terminal that answers
 *     nothing from stalling the launch.
 *  2. **Both, or nothing.** The plan refuses a half-answered host (there is
 *     nothing to give back for the half that never spoke), so the ask returns
 *     null rather than a partial reply.
 *  3. **No clock.** Rounds of `read(ms)` rather than a deadline comparison: a
 *     test drives the rounds, and a slow round cannot make the code reach a
 *     different branch than a fast one.
 *
 * The bytes written are `surface-plan.ts`'s own `QUERY` — one vocabulary, one
 * place, so the probe and the TUI cannot spell the question differently.
 */

import { QUERY, parseOscReply } from "./surface-plan";
import type { SurfaceReply } from "./surface-plan";

export interface AskPorts {
  /** Write to the terminal. The caller owns the fd. */
  write(bytes: string): void;
  /** Whatever arrived within `ms` — the empty string when nothing did. */
  read(ms: number): Promise<string>;
}

export interface AskResult {
  /** The raw strings the host sent — what a give-back must return. Null when
   *  the host did not answer **both**; a half-answer is no answer, and the plan
   *  can give back only what was said. */
  reply: SurfaceReply | null;
  /** The parsed hex, lowercased, for choosing a card. Null with `reply`. */
  bgHex: string | null;
  fgHex: string | null;
  /** Whatever was consumed but was **not** part of an answer — on the launch
   *  path that is a keystroke, and sometimes it is the only one. The caller must
   *  hand this to the key loop on **every** path, the silent one included: a
   *  reader that swallows it is a reader that ate the `q` (measured 2026-12-30,
   *  a hung smoke run in each direction). */
  leftover: string;
}

/** 50ms is ten times the worst answer measured (4.6ms, Zed, 2026-12-29) and
 *  shorter than a frame. The probe's own default is 150ms because it is a
 *  diagnostic; this one is on the launch path. */
export const ASK_TIMEOUT_MS = 50;

/** Four rounds: a 200ms ceiling, which is a visible hesitation and therefore the
 *  outside of acceptable — a host that has not spoken by then is a host we leave
 *  alone rather than one we wait for. */
export const ASK_ROUNDS = 4;

/** A reply is ~24 bytes; 4 KiB is the point at which something else is talking
 *  on the wire (a paste, a runaway host) and the answer stops being trustworthy. */
export const BYTE_CAP = 4096;

/** Ask the glass for its pair. Both queries go out together — each reply is
 *  tagged by code, so a host that answers in either order parses — and the result
 *  is null unless *both* have answered by the ceiling. */
export async function askPair(
  ports: AskPorts,
  timeoutMs: number = ASK_TIMEOUT_MS,
  rounds: number = ASK_ROUNDS,
): Promise<AskResult> {
  ports.write(QUERY.bg);
  ports.write(QUERY.fg);

  let seen = "";
  /** Everything consumed that was not an answer. Recomputed each round, and it
   *  is what the caller must still hand to the key loop. */
  let leftover = "";

  for (let i = 0; i < rounds; i++) {
    const chunk = await ports.read(timeoutMs);
    if (chunk) seen += chunk;
    const bg = parseOscReply(seen, 11);
    const fg = parseOscReply(seen, 10);
    // A answered sequence is a reply and not a keystroke; everything after the
    // last one is the reader's. Cut at the furthest terminator, keep the tail.
    const ends = [bg?.end ?? 0, fg?.end ?? 0];
    leftover = seen.slice(Math.max(...ends));
    if (bg?.hex && fg?.hex) {
      return {
        reply: { bg: bg.raw, fg: fg.raw },
        bgHex: bg.hex.toLowerCase(),
        fgHex: fg.hex.toLowerCase(),
        leftover,
      };
    }
    if (seen.length > BYTE_CAP) return { reply: null, bgHex: null, fgHex: null, leftover: "" };
  }
  // No answer by the ceiling: the host is silent, and whatever it did not say is
  // still the reader's — including a keystroke that arrived while we waited.
  return { reply: null, bgHex: null, fgHex: null, leftover };
}

/** The production ports over a terminal fd pair. Kept here rather than in the
 *  caller so the TUI does not grow a second copy of the listener bookkeeping —
 *  and so the timeout in one place is the timeout everywhere. */
export function terminalPorts(
  stdin: { on(e: "data", f: (d: Uint8Array | string) => void): unknown; off(e: "data", f: (d: Uint8Array | string) => void): unknown },
  stdout: { write(s: string): unknown },
): AskPorts {
  return {
    write: (bytes) => void stdout.write(bytes),
    read: (ms) =>
      new Promise<string>((resolve) => {
        let settled = false;
        const done = (value: string): void => {
          if (settled) return;
          settled = true;
          stdin.off("data", onData);
          resolve(value);
        };
        const onData = (d: Uint8Array | string): void =>
          done(typeof d === "string" ? d : new TextDecoder().decode(d));
        stdin.on("data", onData);
        setTimeout(() => done(""), ms);
      }),
  };
}
