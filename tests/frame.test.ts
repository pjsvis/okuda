import { describe, expect, test } from "bun:test";
import { FLOOR, oklchL, ratio } from "../src/pair";
import { NOT_ON_GROUND, PAIRS } from "../scripts/contrast";
import {
  GLASS,
  INK,
  IDENTITY_ROLES,
  SLOTS,
  UNPLACED,
  frameProblems,
  frameText,
  resolveFrame,
} from "../src/frame";
import glassPreset from "../src/palettes/okuda-glass.json";

const rows = resolveFrame();

describe("frame — the glass is beside the ink, and holds only what the ink cannot", () => {
  test("no glass colour is already an ink role", () => {
    // The split's whole rule: a colour the ink table holds is not written twice.
    // The control matters — this test would pass vacuously on an empty glass.
    const held = Object.entries(INK)
      .filter(([, v]) => typeof v === "string" && v)
      .map(([, v]) => v as string);
    expect(held.length).toBeGreaterThan(20);
    const glass: [string, string][] = Object.entries(glassPreset).flatMap(([k, v]) =>
      typeof v === "string" ? [[k, v] as [string, string]] : Object.entries(v as Record<string, string>).map(([n, h]) => [`${k}.${n}`, h as string]),
    );
    expect(glass.length).toBe(11);
    for (const [key, hex] of glass) expect({ key, twice: held.includes(hex) }).toEqual({ key, twice: false });
  });

  test("the frame's pair is the ladder's rung, not a second copy of it", () => {
    const rung = PAIRS.find((p) => p.n === GLASS.rung);
    expect(rung).toBeDefined();
    expect({ bg: GLASS.ground, fg: GLASS.ink }).toEqual({ bg: rung!.bg, fg: rung!.fg });
    expect(ratio(GLASS.ground, GLASS.ink)).toBeCloseTo(10.6, 1);
  });
});

describe("frame — the projection: sixteen positions, sixteen sources", () => {
  test("one row per slot, in order, each a six-digit hex", () => {
    expect(rows.length).toBe(16);
    expect(rows.map((r) => r.slot)).toEqual([...Array(16).keys()]);
    expect(Object.keys(SLOTS).length).toBe(16);
    for (const r of rows) expect(r.hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  test("the ratios are the instrument's, measured against the frame's own ground", () => {
    // Not a second calculation: the receipt and the reading come from `ratio`.
    for (const r of rows) expect(r.ratio).toBeCloseTo(ratio(r.hex, GLASS.ground), 10);
    for (const r of rows) expect(r.l).toBeCloseTo(oklchL(r.hex), 10);
  });

  test("the two sub-floor slots are the declared two, and one quotes the house's own reason", () => {
    const under = rows.filter((r) => r.ratio < FLOOR).map((r) => r.slot);
    expect(under).toEqual([0, 8]);
    // The quiet register's exemption is the ground page's, quoted rather than
    // paraphrased — a second wording would be a second reason.
    expect(rows[8]!.why).toBe(NOT_ON_GROUND.muted!);
    for (const r of rows.filter((r) => r.ratio < FLOOR)) expect(r.why).toBeTruthy();
  });

  test("nothing in the frame is brighter than the palette's ceiling lamp", () => {
    // Halation, not hierarchy: `state-todo` is where the palette stops lifting
    // (colors.toml:28). A slot above it would be a colour the ink table refused.
    const ceiling = Math.max(...Object.entries(INK).filter(([, v]) => typeof v === "string" && v.startsWith("#")).map(([, v]) => oklchL(v as string)));
    expect(ceiling).toBeCloseTo(0.91, 2);
    for (const r of rows) expect({ slot: r.slot, under: r.l <= ceiling + 1e-9 }).toEqual({ slot: r.slot, under: true });
  });
});

describe("frame — the brights are lifts, and slot 11 says why it is not", () => {
  const lifted = rows.filter((r) => r.liftOf !== undefined);

  test("four of the eight bright positions claim a lift, and eleven does not", () => {
    expect(lifted.map((r) => r.slot)).toEqual([9, 10, 12, 13, 14]);
    expect(rows[11]!.liftOf).toBeUndefined();
    expect(rows[11]!.why).toContain("ceiling");
  });

  test("every claimed lift is brighter in both L and ratio than its base", () => {
    // The claim a bright can honestly make on a recorded (not derived) value.
    for (const r of lifted) {
      const base = rows[r.liftOf!]!;
      expect({ slot: r.slot, brighterL: r.l > base.l }).toEqual({ slot: r.slot, brighterL: true });
      expect({ slot: r.slot, brighterRatio: r.ratio > base.ratio }).toEqual({ slot: r.slot, brighterRatio: true });
    }
  });

  test("the control: the gate refuses a bright that is not a lift", () => {
    // Detector needs a control. A frame whose slot 9 is dimmer than its base
    // must fail — otherwise the lift test above is decoration.
    const broken = rows.map((r) => (r.slot === 9 ? { ...r, l: 0.1, ratio: 1.01 } : r));
    const problems = frameProblems(broken);
    expect(problems.some((p) => p.includes("slot 9 claims to lift slot 1"))).toBe(true);
  });
});

describe("frame — the drops are named, and the identity is complete", () => {
  test("the gate is silent on the committed frame", () => {
    expect(frameProblems(rows)).toEqual([]);
  });

  test("heading and table-header are the only identity hues without a slot", () => {
    expect(UNPLACED.map((u) => u.role)).toEqual(["heading", "table-header"]);
    const placed = new Set(rows.map((r) => r.source));
    for (const u of UNPLACED) expect(placed.has(u.role)).toBe(false);
  });

  test("every identity role is placed or declared dropped — nothing is forgotten", () => {
    const placed = new Set(rows.map((r) => r.source));
    const declared = new Set(UNPLACED.map((u) => u.role));
    for (const role of IDENTITY_ROLES) {
      expect({ role, known: placed.has(role) || declared.has(role) }).toEqual({ role, known: true });
    }
  });

  test("the identity hexes are the ones the palette page records", () => {
    // A palette move is a decision; this makes it announce itself.
    const identity = Object.fromEntries(IDENTITY_ROLES.map((r) => [r, INK[r]]));
    expect(identity).toEqual({
      heading: "#99ccff",
      alert: "#ff5555",
      "state-ok": "#5fd35f",
      "state-todo": "#ffe066",
      "badge-bg": "#ffaa00",
      link: "#66ddff",
      "diagram-border": "#5e8bbf",
      "state-parked": "#a06fa8",
      muted: "#445566",
      "table-header": "#c8b878",
    });
  });

  test("the control: a frame that forgets a role is refused by name", () => {
    const thin = SLOTS.map((s) => (s.role === "muted" ? {} : s));
    const problems = frameProblems(resolveFrame(GLASS, INK), GLASS, INK);
    expect(problems).toEqual([]);
    const withoutMuted = thin.map((s, slot) => {
      const source = (s.role ?? s.glass) as string;
      return { slot, from: source, hex: "#000000", source: source as never, ratio: 1, l: 0 };
    });
    expect(frameProblems(withoutMuted).some((p) => p.includes("muted"))).toBe(true);
  });
});

describe("frame — the reading", () => {
  test("the page names every slot, the drops, and the keys outside the frame", () => {
    const text = frameText(rows);
    for (const r of rows) expect(text).toContain(r.hex);
    for (const u of UNPLACED) expect(text).toContain(u.role);
    for (const key of ["cursor", "cursorText", "selection", "selectionInk"]) expect(text).toContain(key);
    expect(text).toContain(`floor: ${FLOOR}:1`);
  });
});
