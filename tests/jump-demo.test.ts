import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DEMO_ROWS, composeMenu, readRegistry, slugify, stateGlyph, jumpToken, tableRow, walk } from "../scripts/jump-demo";
import { extractJumps } from "../src/tui";

/** The repo root, so a test resolves the same path the compositor does. */
const ROOT = join(import.meta.dir, "..");

describe("jump-demo — slugify (the slug is a title, never a stem)", () => {
  test("strips the `Brief:` classification prefix", () => {
    expect(slugify("Brief: Viewport padding — upper and lower render margins"))
      .toBe("Viewport padding — upper and lower render margins");
  });
  test("strips `Decision:` (case-insensitive)", () => {
    expect(slugify("Decision: adopt OKF v0.2")).toBe("adopt OKF v0.2");
  });
  test("stem form: strips the numeric sequence prefix, spaces + capitalises", () => {
    expect(slugify("decision: 011-zero-notification-stillness-and-decoupled-inbox-watchers"))
      .toBe("Zero notification stillness and decoupled inbox watchers");
  });
  test("stem form: the number belongs to the jump token, not the slug", () => {
    expect(slugify("brief: 042-build-the-launcher")).toBe("Build the launcher");
  });
  test("non-stem title: legitimate hyphens preserved (code-fence, soft-wrap, ADR-014)", () => {
    expect(slugify("Brief: Elision primitive — close ADR-014, fix the code-fence soft-wrap lie"))
      .toBe("Elision primitive — close ADR-014, fix the code-fence soft-wrap lie");
  });
  test("title with no class prefix passes through untouched", () => {
    expect(slugify("Rooted Gloam — silo badge and document callsigns"))
      .toBe("Rooted Gloam — silo badge and document callsigns");
  });
});

describe("jump-demo — stateGlyph (a registry status; deviations earn their mark)", () => {
  test("rejected → ✗", () => {
    expect(stateGlyph("rejected")).toBe("\u2717");
  });
  test("parked → ⋮", () => {
    expect(stateGlyph("parked")).toBe("\u22ee");
  });
  test("accepted → ✓", () => {
    expect(stateGlyph("Accepted")).toBe("\u2713");
  });
  test("open, in_progress, ready, done → no glyph (the default; a column of marks is decoration)", () => {
    for (const s of ["open", "in_progress", "ready", "done", "Proposed"]) expect(stateGlyph(s)).toBe("");
  });
  test("case-insensitive: REJECTED → ✗", () => {
    expect(stateGlyph("REJECTED")).toBe("\u2717");
  });
});

describe("jump-demo — jumpToken (mixed digits from 12 — ADR-021 amended: the doubled-pair canon, 2026-09-12)", () => {
  test("item 0 (the first) → 12, not 01 — and never 11, which is reserved", () => {
    expect(jumpToken(0)).toBe("12");
  });
  test("item 1 → 13", () => {
    expect(jumpToken(1)).toBe("13");
  });
  test("a ≤8-item list never pays the 0-key stretch (12–19 are 0-free)", () => {
    for (let i = 0; i < 8; i++) expect(jumpToken(i)).not.toContain("0");
  });
  test("the 9th item (i=8 → 20) reintroduces the 0 — the decade boundary bites one item earlier now", () => {
    expect(jumpToken(8)).toBe("20");
    expect(jumpToken(8)).toContain("0");
  });
  test("the two-digit ceiling: item 79 → 98 (80 mixed-digit tokens); item 80 goes three-digit", () => {
    expect(jumpToken(79)).toBe("98");
    expect(jumpToken(80)).toBe("100");
  });
  test("the sequence skips the doubled pairs in place: 21 → 23, 32 → 34", () => {
    expect(jumpToken(9)).toBe("21");
    expect(jumpToken(10)).toBe("23");
    expect(jumpToken(19)).toBe("32");
    expect(jumpToken(20)).toBe("34");
  });
  test("01-09 and every doubled pair are reserved — jumpToken never emits them (the canon)", () => {
    for (let i = 0; i < 80; i++) {
      const n = Number(jumpToken(i));
      expect(n).toBeGreaterThanOrEqual(12);
      expect(n % 11).not.toBe(0); // never 22, 33, … — the actuator class
    }
  });
});

describe("tableRow — the three-column form (td-bdfce0)", () => {
  test("content → address → action; wiring hides in the row's comment", () => {
    const r = tableRow("Ephemeral index generation", "", "BRF-INDEX-JUMP", "14", "briefs/x.md");
    expect(r).toBe("| *Ephemeral index generation* | BRF-INDEX-JUMP | **14** <!-- %%okuda-rhs:14%% briefs/x.md --> |");
  });
  test("the glyph nests as a trailing mark on the slug — no glyph column", () => {
    const r = tableRow("Viewport padding", "\u2717", "BRF-VIEWPORT-PADDING", "11", "briefs/v.md");
    expect(r).toBe("| *Viewport padding* \u2717 | BRF-VIEWPORT-PADDING | **11** <!-- %%okuda-rhs:11%% briefs/v.md --> |");
  });
  test("absent callsign renders an empty cell — honest, not derived", () => {
    const r = tableRow("A slug", "", "", "12", "briefs/y.md");
    expect(r).toContain("| *A slug* |  | **12**");
  });
  test("the row's wiring resolves through extractJumps (line-scan)", async () => {
    const { extractJumps } = await import("../src/tui");
    const row = tableRow("A slug", "", "BRF-A", "15", "briefs/a.md");
    const jumps = extractJumps(`| Document | Callsign | # |\n|---|---|---|\n${row}\n`);
    expect(jumps.get(15)).toBe("briefs/a.md");
  });
});

describe("jump-demo — the walk (registry rows, not a directory)", () => {
  const entries = walk(ROOT);

  test("the walk returns the demo's eight: seven living, then one archived rejection", () => {
    expect(entries).toHaveLength(DEMO_ROWS + 1);
    expect(entries.filter((e) => e.tier === "briefs")).toHaveLength(DEMO_ROWS);
    expect(entries.at(-1)!.tier).toBe(".archive/briefs");
    expect(entries.at(-1)!.status.toLowerCase()).toContain("rejected");
  });

  test("every walked file resolves on disk — the check the units never made", () => {
    // The defect was an entry point naming a path the archive had moved, while
    // the unit tests stayed green because they never walked. This walks, and
    // resolves each row the way the reader's jump will.
    for (const e of entries) expect(existsSync(join(ROOT, e.tier, e.file))).toBe(true);
  });

  test("the composed document resolves end to end — every row is a live jump", () => {
    const jumps = extractJumps(composeMenu(entries));
    expect(jumps.size).toBe(entries.length);
    for (const path of jumps.values()) expect(existsSync(join(ROOT, path))).toBe(true);
  });

  test("eight rows pay no zero-key stretch — the token run is 12–19", () => {
    const tokens = [...extractJumps(composeMenu(entries)).keys()].sort((a, b) => a - b);
    expect(tokens).toEqual([12, 13, 14, 15, 16, 17, 18, 19]);
  });

  test("the newest living row leads — the walk orders before it composes", () => {
    const dates = entries.slice(0, DEMO_ROWS).map((e) => e.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
});

describe("jump-demo — readRegistry (a malformed line is skipped, never fatal)", () => {
  test("JSON rows ride through with their tier; junk is dropped", async () => {
    const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(join(tmpdir(), "okuda-reg-"));
    const file = join(dir, "INDEX.jsonl");
    try {
      writeFileSync(
        file,
        '{"file":"a.md","date":"2026-01-01","status":"open","summary":"A"}\n' +
          "not json\n\n" +
          '{"file":"b.md","date":"2026-01-02","status":"rejected","summary":"B","callsign":"BRF-B"}\n',
      );
      const rows = readRegistry(file, "briefs");
      expect(rows.map((r) => r.file)).toEqual(["a.md", "b.md"]);
      expect(rows.every((r) => r.tier === "briefs")).toBe(true);
      expect(rows[1]!.callsign).toBe("BRF-B");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
