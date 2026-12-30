import { describe, expect, test } from "bun:test";
import { cardFor } from "../src/card";
import { INK } from "../src/frame";
import { ratio } from "../src/pair";

/** ── Which card a measured ground asks for ──
 *
 *  The control runs first and it is our own ground: on `#221f1c` the chooser must
 *  return the card the tree already ships, so a change of behaviour here would be
 *  a change to every session on the reference pair. Only then the foreign grounds
 *  the receipts measured, and the arithmetic that says the choice matters.
 */

const GROUNDS = {
  ours: "#221f1c",
  appleDark: "#212734",
  zed: "#32302f",
  appleLight: "#ffffff",
  lightPaper: "#fffcf0",
} as const;

/** Roles painted **on the ground**. `badge-fg` is excluded because it paints on
 *  `badge-bg`; counting it against the page is the measurement error that makes
 *  a palette look broken when it is not. */
const onGround = (palette: Record<string, unknown>): [string, string][] =>
  Object.entries(palette).filter(
    (e): e is [string, string] => typeof e[1] === "string" && /^#[0-9a-f]{6}$/i.test(e[1]) && e[0] !== "badge-fg",
  );

const under = (palette: Record<string, unknown>, ground: string, floor = 3): [string, string][] =>
  onGround(palette).filter(([, hex]) => ratio(ground, hex) < floor);

describe("card — the control is our own ground", () => {
  test("on the reference pair the chooser returns the shipped card", () => {
    const card = cardFor(GROUNDS.ours);
    expect(card.name).toBe("dark");
    // The card *is* the shipped table, not a copy of it: one role compared is
    // enough to catch a second derivation wearing the same name.
    expect(card.palette.heading).toBe(INK.heading);
  });

  test("the receipt names both ratios, so the choice is never a mystery", () => {
    expect(cardFor(GROUNDS.ours).why).toMatch(/dark ink \d+\.\d\d:1 vs light ink \d+\.\d\d:1/);
  });
});

describe("card — the grounds the receipts measured", () => {
  for (const [name, ground] of [
    ["Apple Terminal dark", GROUNDS.appleDark],
    ["Zed's terminal (gruvbox)", GROUNDS.zed],
  ] as const) {
    test(`${name} keeps the dark card`, () => {
      expect(cardFor(ground).name).toBe("dark");
    });
  }

  for (const [name, ground] of [
    ["Apple Terminal light", GROUNDS.appleLight],
    ["the light card's own paper", GROUNDS.lightPaper],
  ] as const) {
    test(`${name} asks for the light card`, () => {
      const card = cardFor(ground);
      expect(card.name).toBe("light");
      // …and it is a different table, so the renderer has something else to
      // paint. A card that named itself light while shipping the dark roles
      // would pass a name check and change no byte.
      expect(card.palette.heading).not.toBe(INK.heading);
    });
  }

  test("an unreadable ground gets the shipped card rather than a coin flip", () => {
    const card = cardFor("not-a-colour");
    expect(card.name).toBe("dark");
    expect(card.why).toContain("unreadable");
  });
});

describe("card — the choice is visible in the arithmetic, not just the name", () => {
  // Apple Terminal's light theme, 2026-12-29. This is the measurement the whole
  // phase exists for: the shipped card on a white host, and the card the chooser
  // picks instead.
  const dark = { ...INK } as Record<string, unknown>;
  const light = cardFor(GROUNDS.appleLight).palette as unknown as Record<string, unknown>;

  test("the shipped card on white breaks sixteen of twenty-two on-ground roles", () => {
    const broken = under(dark, GROUNDS.appleLight);
    expect(broken.length).toBeGreaterThanOrEqual(15);
    expect(broken.map(([r]) => r)).toContain("state-todo");
  });

  test("the chosen card on white leaves one — the far register, on purpose", () => {
    const broken = under(light, GROUNDS.appleLight);
    expect(broken.length).toBeLessThanOrEqual(1);
    expect(broken.map(([r]) => r)).toEqual(["muted"]);
  });
});

describe("card — a declaration, or just the default", () => {
  test("the shipped table is a default: the glass may speak over it", async () => {
    const { isShippedPalette } = await import("../src/card");
    expect(isShippedPalette(INK)).toBe(true);
  });

  test("one dimmed role is a statement, and it stands", async () => {
    const { isShippedPalette } = await import("../src/card");
    // `body` is the role a principal most often declares (a dimmer prose ink).
    expect(isShippedPalette({ ...INK, body: "#9a9a9a" })).toBe(false);
  });
});
