import { describe, expect, test } from "bun:test";
import { cellTests, paintReceipt } from "../scripts/probe-paint";

/** ── The paint probe's bytes, and the receipt it can and cannot claim ──
 *
 *  The interactive half is the operator's; what a test can hold is that each test
 *  draws the thing it says it draws, and that the receipt never turns an
 *  unanswered test into a pass. That second rule is the instrument's whole
 *  honesty: a probe whose silence reads as success is the failure this house
 *  keeps rediscovering.
 */

const HOST = { TERM: "xterm-256color", COLORTERM: "truecolor", TERM_PROGRAM: "ghostty" };

describe("probe-paint — each test draws what it claims", () => {
  test("the badge test is bg = fg = the heading blue — the pattern render.ts emits", () => {
    const badge = cellTests().find((t) => t.id === "badge-24bit")!;
    expect(badge.bytes).toContain("\x1b[48;2;153;204;255m");
    expect(badge.bytes).toContain("\x1b[38;2;153;204;255m");
    expect(badge.bytes).toContain("####");
  });

  test("the three depths are three different spellings, so a failure names the limit", () => {
    const by = Object.fromEntries(cellTests().map((t) => [t.id, t.bytes]));
    expect(by["bg-24bit"]).toContain("\x1b[48;2;0;0;255m");
    expect(by["bg-256"]).toContain("\x1b[48;5;21m");
    expect(by["bg-16"]).toContain("\x1b[41m");
  });

  test("the compositing test is marked soft — a compositor is a fact, not a defect", () => {
    expect(cellTests().find((t) => t.id === "composite")!.soft).toBe(true);
  });
});

describe("probe-paint — the receipt never launders silence", () => {
  const verdict = (id: string, seen: "yes" | "no" | "unknown") => ({ test: cellTests().find((t) => t.id === id)!, seen });

  test("all yes is PAINTABLE, and it says by whom the verdict was given", () => {
    const lines = paintReceipt(HOST, cellTests().map((t) => ({ test: t, seen: "yes" as const })));
    expect(lines.join("\n")).toContain("PAINTABLE");
    expect(lines.join("\n")).toContain("reported by the operator, not measured");
  });

  test("a no on the badge stops the verdict there — and names the site", () => {
    const lines = paintReceipt(HOST, [
      verdict("badge-24bit", "no"),
      { test: cellTests().find((t) => t.id === "bg-24bit")!, seen: "yes" },
    ]);
    expect(lines.join("\n")).toContain("NOT PAINTABLE at badge-24bit");
  });

  test("an unanswered test is INCOMPLETE, never a pass", () => {
    const lines = paintReceipt(HOST, [
      { test: cellTests().find((t) => t.id === "badge-24bit")!, seen: "yes" },
      verdict("bg-24bit", "unknown"),
    ]);
    expect(lines.join("\n")).toContain("INCOMPLETE");
    expect(lines.join("\n")).not.toContain("PAINTABLE —");
  });

  test("a soft failure is a note, not a broken host", () => {
    const lines = paintReceipt(
      HOST,
      cellTests().map((t) => ({ test: t, seen: (t.soft ? "no" : "yes") as "yes" | "no" })),
    );
    expect(lines.join("\n")).toContain("PAINTABLE");
    expect(lines.join("\n")).toContain("composites");
  });
});

describe("probe-paint — the wording a receipt can and cannot trust", () => {
  test("the 256/16 rows ask about placement, not the colour's identity", () => {
    // Rex answered NO to both, and the row said "a BLUE block" — but those depths
    // are the host's palette, which a theme may remap. "Not blue" is not "not
    // painted", so the question had to stop naming a colour.
    for (const id of ["bg-256", "bg-16"]) {
      const t = cellTests().find((x) => x.id === id)!;
      expect(t.ask).toContain("SOME colour");
      expect(t.ask).not.toContain("BLUE");
      expect(t.ask).not.toContain("RED");
    }
  });

  test("glyph-vanish isolates the badge's real dependency: a same-colour glyph", () => {
    const t = cellTests().find((x) => x.id === "glyph-vanish")!;
    // Two blocks: one carrying a glyph, one empty, both on the same background.
    expect(t.bytes.match(/\x1b\[48;2;153;204;255m/g)).toHaveLength(2);
    expect(t.bytes).toContain("####");
    expect(t.means).toContain("alpha");
  });
});
