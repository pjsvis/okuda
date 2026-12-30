import { describe, expect, test } from "bun:test";
import { ASK_ROUNDS, BYTE_CAP, askPair, terminalPorts, type AskPorts } from "../src/surface-read";
import { QUERY } from "../src/surface-plan";

/** ── The ask, without a terminal ──
 *
 *  Two ports and a canned script. The control is the two-reply case; everything
 *  after it is a way for the ask to be wrong in a way a terminal would hide —
 *  a half-answer, silence, a late arrival (the one that becomes phantom keys),
 *  and a runaway.
 */

const BOTH = `\x1b]11;rgb:ffff/ffff/ffff\x1b\\\x1b]10;rgb:3aba/4854/5149\x1b\\`;

const ports = (chunks: string[]): AskPorts & { written: string[]; reads: number } => {
  const written: string[] = [];
  let reads = 0;
  return {
    written,
    get reads() {
      return reads;
    },
    write: (b) => void written.push(b),
    read: async () => {
      const next = chunks[reads] ?? "";
      reads += 1;
      return next;
    },
  } as AskPorts & { written: string[]; reads: number };
};

describe("surface-read — the control: two answers, both parsed", () => {
  test("one chunk carrying both replies is enough", async () => {
    const p = ports([BOTH]);
    const got = await askPair(p);
    expect(got.bgHex).toBe("#ffffff");
    expect(got.fgHex).toBe("#3a4851");
    // The raw strings are what a give-back must return — kept, not re-serialised.
    expect(got.reply!.bg).toBe("rgb:ffff/ffff/ffff");
    expect(got.reply!.fg).toBe("rgb:3aba/4854/5149");
  });

  test("the questions are surface-plan's own bytes, in order", async () => {
    const p = ports([BOTH]);
    await askPair(p);
    expect(p.written).toEqual([QUERY.bg, QUERY.fg]);
  });
});

describe("surface-read — the ways it declines", () => {
  test("a half-answer is nothing: the plan cannot give back what never spoke", async () => {
    const p = ports([`\x1b]11;rgb:2222/1f1f/1c1c\x1b\\`]);
    const got = await askPair(p);
    expect(got.reply).toBeNull();
    expect(got.leftover).toBe(""); // the half that answered was still a reply
    expect(p.reads).toBe(ASK_ROUNDS); // and it stopped
  });

  test("silence costs exactly the rounds, no more — and hands the keystroke back", async () => {
    const p = ports(["q"]);
    const got = await askPair(p);
    expect(got.reply).toBeNull();
    expect(got.leftover).toBe("q"); // the `q` that hung the first smoke run
    expect(p.reads).toBe(ASK_ROUNDS);
  });

  test("a late reply is still consumed — the round that would have become keystrokes", async () => {
    const p = ports(["", BOTH]);
    const got = await askPair(p);
    expect(got.bgHex).toBe("#ffffff");
    expect(p.reads).toBe(2);
  });

  test("a runaway on the wire is refused rather than parsed", async () => {
    const p = ports(["x".repeat(BYTE_CAP + 1)]);
    expect((await askPair(p)).reply).toBeNull();
  });
});

describe("surface-read — the production ports", () => {
  test("a listener is attached, fed, and removed", async () => {
    const listeners = new Set<(d: string) => void>();
    const stdin = {
      on: (_e: "data", f: (d: string | Uint8Array) => void) => void listeners.add(f as (d: string) => void),
      off: (_e: "data", f: (d: string | Uint8Array) => void) => void listeners.delete(f as (d: string) => void),
    };
    const written: string[] = [];
    const stdout = { write: (s: string) => void written.push(s) };

    const p = terminalPorts(stdin, stdout);
    const pending = p.read(50);
    // The reply lands on the next turn, as a real terminal's would.
    setTimeout(() => {
      for (const f of listeners) f(BOTH);
    }, 0);
    expect(await pending).toBe(BOTH);
    expect(listeners.size).toBe(0); // nothing left behind to eat a keystroke
    await p.read(1);
  });
});

describe("surface-read — the bytes that are not the answer", () => {
  test("a keystroke riding in the same read is handed back, not swallowed", async () => {
    const p = ports([`${BOTH}q`]);
    const got = await askPair(p);
    expect(got.leftover).toBe("q");
  });

  test("with nothing after the answers, the leftover is empty", async () => {
    const p = ports([BOTH]);
    expect((await askPair(p)).leftover).toBe("");
  });
});
