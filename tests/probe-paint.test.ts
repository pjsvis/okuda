import { describe, expect, test } from "bun:test";
import { cellTests, paintReceipt, reproScript } from "../scripts/probe-paint";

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

  test("a no on the badge names the property, not the host's ability to paint", () => {
    // This test asserted "NOT PAINTABLE at badge-24bit" until Rex's second receipt
    // showed a host can paint every background depth and still show the glyph. The
    // verdict now states the capability that failed; the old wording contradicted
    // the rows printed above it.
    const lines = paintReceipt(HOST, [
      verdict("badge-24bit", "no"),
      { test: cellTests().find((t) => t.id === "bg-24bit")!, seen: "yes" },
    ]).join("\n");
    expect(lines).toContain("does not hide a glyph in its own colour");
    expect(lines).not.toContain("NOT PAINTABLE");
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
    // The cause is a contrast floor rewriting the text colour — not an
    // unavoidable property of the terminal. Rex's own settings settled it:
    // `Improve text contrast` on made the marks, and the switch that gates it
    // (Force theme palette for text) off made the badge flat again.
    expect(t.means).toContain("contrast floor");
    expect(t.means).toContain("Improve text contrast");
  });
});

describe("probe-paint — the verdict must not contradict its own rows", () => {
  const at = (id: string) => cellTests().find((t) => t.id === id)!;

  test("Rex's second receipt: every depth paints, the glyph still shows", () => {
    // Measured 2026-12-30. bg-24bit/256/16 all ok, composite ok, glyph-vanish NO.
    // The old verdict called that "NOT PAINTABLE", which the rows above it deny.
    const lines = paintReceipt(
      HOST,
      cellTests().map((t) => ({
        test: t,
        seen: (t.id === "badge-24bit" || t.id === "glyph-vanish" ? "no" : "yes") as "yes" | "no",
      })),
    ).join("\n");
    expect(lines).toContain("PAINTS, but does not hide a glyph in its own colour");
    // …and it points at the switch that produced it, so the next reader does not
    // file a bug against a terminal that is doing what it was asked.
    expect(lines).toContain("contrast setting");
    expect(lines).not.toContain("NOT PAINTABLE");
  });

  test("a background that does not take is still called what it is", () => {
    const lines = paintReceipt(
      HOST,
      cellTests().map((t) => ({ test: t, seen: (t.id === "bg-24bit" ? "no" : "yes") as "yes" | "no" })),
    ).join("\n");
    expect(lines).toContain("NOT PAINTABLE at bg-24bit");
  });

  test("badge failure with no depth passing is not blamed on the badge", () => {
    const lines = paintReceipt(
      HOST,
      cellTests().map((t) => ({ test: t, seen: (t.id === "badge-24bit" ? "no" : "unknown") as "yes" | "no" | "unknown" })),
    ).join("\n");
    expect(lines).toContain("no background depth passed to compare against");
    expect(lines).toContain("INCOMPLETE");
  });

  test("the shipped control still passes outright", () => {
    expect(paintReceipt(HOST, cellTests().map((t) => ({ test: t, seen: "yes" as const }))).join("\n")).toContain(
      "PAINTABLE — the badge pattern, all three depths",
    );
  });
});

describe("probe-paint — the reproduction a report can carry", () => {
  test("it is the probe's own bytes, not a hand-typed copy", () => {
    const script = reproScript().join("\n");
    const vanish = cellTests().find((t) => t.id === "glyph-vanish")!.bytes.replace(/\x1b/g, "\\033");
    const control = cellTests().find((t) => t.id === "bg-24bit")!.bytes.replace(/\x1b/g, "\\033");
    expect(script).toContain(vanish);
    expect(script).toContain(control);
  });

  test("it is printf-safe: no quote, no backslash but the escapes, no format spec", () => {
    for (const line of reproScript().filter((l) => l.startsWith("printf "))) {
      const body = line.slice("printf '".length, -1);
      expect(body).not.toContain("'");
      expect(body).not.toContain("%");
      // every backslash must begin an escape printf understands: \033 or \n
      expect(body.replace(/\\033/g, "").replace(/\\n/g, "")).not.toContain("\\");
    }
  });

  test("it carries the control, because a repro without one invites 'that's your terminal'", () => {
    const script = reproScript().join("\n");
    expect(script).toContain("the control");
    expect(script).toContain("48;2;0;0;255");
  });
});
