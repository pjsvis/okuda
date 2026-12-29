import { describe, expect, test } from "bun:test";
import {
  emitGhostty,
  emitHerdr,
  emitOmarchy,
  herdrLosses,
  omarchyMissing,
} from "../scripts/palette";
import { themeVariants } from "../scripts/contrast";
import { GLASS, INK, resolveFrame } from "../src/frame";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const rows = resolveFrame();
const hexes = new Set(rows.map((r) => r.hex));

/** Every hex a format emits, in file order. */
const hexesIn = (text: string): string[] => text.match(/#[0-9a-f]{6}/g) ?? [];

describe("emit — a target never invents a colour", () => {
  const emissions = { ghostty: emitGhostty(rows), herdr: emitHerdr(rows), omarchy: emitOmarchy(rows) };

  test("every hex any target emits is a colour the frame or the ink holds", () => {
    const known = new Set([...hexes, ...Object.values(INK).filter((v) => typeof v === "string" && v.startsWith("#")), GLASS.selection, GLASS.cursorText]);
    for (const [target, text] of Object.entries(emissions)) {
      for (const hex of hexesIn(text)) expect({ target, hex, known: known.has(hex) }).toEqual({ target, hex, known: true });
    }
    // The control: the set is not "everything", it is nine-odd colours.
    expect(known.size).toBeLessThan(40);
    expect(hexesIn(emissions.ghostty).length).toBeGreaterThan(16);
  });

  test("two runs are byte-identical", () => {
    for (const emit of [emitGhostty, emitHerdr, emitOmarchy]) expect(emit(resolveFrame())).toBe(emit(rows));
  });
});

describe("emit — ghostty, the libghostty shape", () => {
  const text = emitGhostty(rows);

  test("sixteen palette lines, numbered 0–15 in order", () => {
    const lines = text.split("\n").filter((l) => l.startsWith("palette = "));
    expect(lines.length).toBe(16);
    expect(lines.map((l) => Number(l.match(/^palette = (\d+)=/)![1]))).toEqual([...Array(16).keys()]);
  });

  test("each slot's hex is the projection's, not a second copy", () => {
    for (const r of rows) expect(text).toContain(`palette = ${r.slot}=${r.hex}`);
  });

  test("the six surface keys are all present", () => {
    for (const key of ["background", "foreground", "cursor-color", "cursor-text", "selection-background", "selection-foreground"]) {
      expect(text).toMatch(new RegExp(`^${key} = #[0-9a-f]{6}$`, "m"));
    }
  });

  test("the silo's own corpus reader reads it as the frame's pair", () => {
    // The instrument, not the eye: `just themes <dir>` routes through this.
    const path = join(mkdtempSync(join(tmpdir(), "okuda-emit-")), "okuda");
    writeFileSync(path, text);
    expect(themeVariants(path)).toEqual([{ name: "okuda", bg: GLASS.ground, fg: GLASS.ink }]);
  });

  test("the control: a file with no pair reads as nothing, not as a guess", () => {
    const path = join(mkdtempSync(join(tmpdir(), "okuda-emit-")), "pairless");
    writeFileSync(path, "palette = 0=#221f1c\n");
    expect(themeVariants(path)).toEqual([]);
  });
});

describe("emit — herdr carries the same sixteen hexes in its own wrapper", () => {
  const text = emitHerdr(rows);

  test("the JSON is herdr's shape, and the ansi array is the frame's, in order", () => {
    const j = JSON.parse(text) as { background: string; foreground: string; cursor: string; selection: string; ansi: string[] };
    expect(j.background).toBe(GLASS.ground);
    expect(j.foreground).toBe(GLASS.ink);
    expect(j.cursor).toBe(GLASS.cursor);
    expect(j.selection).toBe(GLASS.selection);
    expect(j.ansi).toEqual(rows.map((r) => r.hex));
  });

  test("ghostty and herdr agree slot for slot — compared, not asserted", () => {
    const ghostty = emitGhostty(rows).split("\n").filter((l) => l.startsWith("palette = ")).map((l) => l.split("=")[2]);
    const herdr = (JSON.parse(text) as { ansi: string[] }).ansi;
    expect(herdr).toEqual(ghostty);
  });

  test("the two lost keys are named, and they are losses of the schema", () => {
    expect(herdrLosses.map((l) => l.split(" —")[0])).toEqual(["cursorText", "selectionInk"]);
    expect(text).not.toContain("cursorText");
  });

  test("the corpus reader reads it as the frame's pair too", () => {
    const path = join(mkdtempSync(join(tmpdir(), "okuda-emit-")), "okuda.json");
    writeFileSync(path, text);
    expect(themeVariants(path)).toEqual([{ name: "okuda.json", bg: GLASS.ground, fg: GLASS.ink }]);
  });
});

describe("emit — omarchy takes the identity the frame cannot hold, and loses the ladder", () => {
  const text = emitOmarchy(rows);

  test("the two ANSI-less identity roles are here — that is what this format buys", () => {
    expect(text).toContain(`accent = "${INK.heading}"`);
    expect(text).toContain(`brown = "${INK["table-header"]}"`);
  });

  test("eight hue keys and six brights, each an ink role or a recorded lift", () => {
    for (const key of ["red", "yellow", "orange", "green", "cyan", "blue", "magenta", "brown"]) {
      expect(text).toMatch(new RegExp(`^${key} = "#[0-9a-f]{6}"$`, "m"));
    }
    for (const key of ["bright_red", "bright_yellow", "bright_green", "bright_cyan", "bright_blue", "bright_magenta"]) {
      expect(text).toMatch(new RegExp(`^${key} = "#[0-9a-f]{6}"$`, "m"));
    }
  });

  test("slot 11's ceiling is carried, not lifted: bright_yellow is state-todo", () => {
    expect(text).toContain(`bright_yellow = "${INK["state-todo"]}"`);
    expect(text).toContain(`yellow = "${INK["state-todo"]}"`);
  });

  test("the five ladder keys are absent and named — not invented", () => {
    for (const key of omarchyMissing) {
      expect(text).not.toMatch(new RegExp(`^${key} =`, "m"));
      expect(text).toContain(key);
    }
    expect(omarchyMissing.length).toBe(5);
  });
});
