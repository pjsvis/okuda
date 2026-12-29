/**
 * frame.ts — the glass, and the sixteen slots it fills (BRF-PALETTE-SOURCE).
 *
 * **The palette is two files, and the division is by object, not by target.**
 * `src/palettes/okuda.json` is the **ink**: twenty-five roles the renderer paints
 * *on some ground it cannot see* (`body` empty on purpose, `ADR-GLASS-INK-073`).
 * `src/palettes/okuda-glass.json` is the **glass**: the ground, the ink, the
 * cursor, the selection pair, and the five brights the ink table has no role for.
 * The split follows one rule — **the glass holds the keys a theme has that no ink
 * role fills, and the ink table fills every slot it can**: the quiet register is
 * `muted`, slot 11 is `state-todo`, slot 15 is the ink again, and none of them is
 * written a second time in the glass. They are siblings rather than one file
 * because five consumers iterate the ink table as `role → hex` and paint
 * whatever they find (`scripts/lightcard.ts:160`, `:232`, `:326`,
 * `scripts/html-palette.ts:18`, `scripts/contrast.ts:489`) — a nested object in
 * the same file would be ratio()'d as if it were a colour. The decision and the
 * refused alternatives are `ADR-GLASS-BESIDE-INK-100`.
 *
 * **The projection is one table, and ANSI's position *is* the vocabulary.**
 * Slot 3 is yellow, slot 9 is bright red — every terminal agrees, so the table
 * names only *which ink* fills each position. There is no second naming layer:
 * a "hue" section mapping `amber → badge-bg` would be a synonym table whose only
 * reader is this file (ADR-100, alternative 2).
 *
 * **Two identity colours have no slot, and they are named rather than folded.**
 * A 16-slot frame has no accent and no brown: `heading` (`#99ccff`) and
 * `table-header` (`#c8b878`) survive in a libghostty theme as non-ANSI keys
 * where the host has them (Omarchy's `accent`, `brown`), and a bare Ghostty
 * config cannot express either. `UNPLACED` is that list, and the drops print.
 *
 * **What the brights can honestly claim.** They are *recorded*, not derived:
 * the derivation that produced them ran 2026-11-15 and was never committed
 * (`machines/…/themes/okuda/colors.toml:29`), so this silo cannot re-derive
 * them. What it can check is the rule a bright must obey — **a bright is a lift
 * of its family: higher perceptual L and a higher ratio than the colour it
 * brightens** — and one slot is declared outside that rule because the lift
 * would invent: slot 11 is `state-todo`, the palette's lightness ceiling
 * (L 0.910), so it stands beside slot 3 rather than above it (`colors.toml:28`).
 *
 * **The 4.5:1 lift is refused.** WCAG's AA body-text number is not this house's
 * floor: `FLOOR` is 3 (non-text marks) and `FLOOR_PROSE` is 7, both calibrated
 * on this palette, and `muted` sits *below* both on purpose. Slot 5
 * (`state-parked`, 4.16:1) clears the house floor; lifting it to 4.5 would be
 * introducing a third threshold to satisfy a number quoted in no document here.
 * ADR-100, alternative 3.
 *
 * Pure — reads two committed JSON files, no IO at call time, no clock.
 */

import inkPreset from "./palettes/okuda.json";
import glassPreset from "./palettes/okuda-glass.json";
import { FLOOR, oklchL, ratio } from "./pair";
import type { Palette, Role } from "./palette";

/** The ground's own keys. `brights` is the one nested object, because six
 *  families is a list rather than six peers of the ground. */
export interface Glass {
  /** The rung of `PAIRS` this frame was declared from — the ladder's entry is
   *  the authority for the pair, and a test compares them rather than trusting
   *  two copies. */
  rung: number;
  ground: string;
  ink: string;
  cursor: string;
  cursorText: string;
  selection: string;
  selectionInk: string;
  /** The five families the ink table has no role for. Slot 11 is `state-todo`
   *  and slot 15 is the ink, so neither is here. */
  brights: Record<BrightName, string>;
}

export type BrightName = "red" | "green" | "blue" | "magenta" | "cyan";

export const GLASS: Glass = glassPreset as Glass;

/** The ink table as committed — *not* `loadPalette()`. A generated theme
 *  declares the identity; the principal's `~/.config/okuda/palette.json` dims
 *  their own prose and must never travel into a host's theme slot. */
export const INK: Palette = inkPreset as Palette;

type GlassKey = Exclude<keyof Glass, "rung" | "brights"> | `brights.${BrightName}`;

/** One slot's source. `liftOf` is the slot it brightens, so the claim "a bright
 *  is a lift" is data rather than prose; `why` is how a slot that obeys no rule
 *  says so out loud. */
export interface SlotSource {
  role?: Role;
  glass?: GlassKey;
  liftOf?: number;
  why?: string;
}

/** Slot index is the position: 0 black, 1 red, 2 green, 3 yellow, 4 blue,
 *  5 magenta, 6 cyan, 7 white, then the same eight, brighter. Nine ink roles and
 *  six glass keys fill it, and two positions are the ink again on purpose. */
export const SLOTS: SlotSource[] = [
  { glass: "ground", why: "the ground fills its own slot — a filled background paints over it" },
  { role: "alert" },
  { role: "state-ok" },
  { role: "badge-bg" },
  { role: "diagram-border" },
  { role: "state-parked" },
  { role: "link" },
  { glass: "ink" },
  { role: "muted", why: "structural — deliberately quiet; the ground page's binding constraint" },
  { glass: "brights.red", liftOf: 1 },
  { glass: "brights.green", liftOf: 2 },
  {
    role: "state-todo",
    why: "held at the palette's ceiling (L 0.910), so slot 3's bright is a different hue (colors.toml:28)",
  },
  { glass: "brights.blue", liftOf: 4 },
  { glass: "brights.magenta", liftOf: 5 },
  { glass: "brights.cyan", liftOf: 6 },
  { glass: "ink", why: "slot 7's ink again — a dark ground cannot carry a brighter one" },
];

/** The identity colours a 16-slot frame cannot hold. Both are hues of the
 *  machines theme (`accent`, `brown`) and neither is expressible in a Ghostty
 *  config, so the loss is declared where the projection is, not discovered by a
 *  reader wondering why `heading` never appears. */
export const UNPLACED: { role: Role; why: string }[] = [
  { role: "heading", why: "no accent slot — an ANSI frame has sixteen positions and none is a section mark" },
  { role: "table-header", why: "no brown slot — the parchment ink is a table role, not a terminal colour" },
];

/** The role names the okuda identity is carried by, in the order the Omarchy
 *  theme read them. A projection is complete when every one of these is either
 *  in a slot or in `UNPLACED`. */
export const IDENTITY_ROLES: Role[] = [
  "heading",
  "alert",
  "state-ok",
  "state-todo",
  "badge-bg",
  "link",
  "diagram-border",
  "state-parked",
  "muted",
  "table-header",
];

/** One resolved slot, with the readings a reader needs to argue about it. */
export interface SlotRow {
  slot: number;
  /** Where the hex came from, spelled for a human: `alert` or `glass.quiet`. */
  from: string;
  hex: string;
  /** The canonical source's own name — a `Role` or a `GlassKey`. */
  source: Role | GlassKey;
  ratio: number;
  l: number;
  /** The slot this one brightens, when it claims to be a lift. */
  liftOf?: number;
  /** Why this slot is exempt from the floor, or why it is not a lift. */
  why?: string;
}

const hexOf = (glass: Glass, key: GlassKey): string => {
  if (key.startsWith("brights.")) {
    const name = key.slice("brights.".length) as BrightName;
    return glass.brights[name];
  }
  return glass[key as Exclude<keyof Glass, "rung" | "brights">];
};

/** The sixteen slots, resolved and measured against the frame's own ground.
 *  Pure. */
export function resolveFrame(glass: Glass = GLASS, ink: Palette = INK): SlotRow[] {
  return SLOTS.map((s, slot) => {
    const source = (s.role ?? s.glass)! as Role | GlassKey;
    const hex = s.role ? ink[s.role] : hexOf(glass, s.glass!);
    return {
      slot,
      from: s.role ? s.role : `glass.${s.glass}`,
      hex,
      source,
      ratio: ratio(hex, glass.ground),
      l: oklchL(hex),
      liftOf: s.liftOf,
      why: s.why,
    };
  });
}

/** **The gate.** Everything the frame claims, checked: every slot is a colour
 *  the ink table or the glass actually holds; every slot clears the house floor
 *  or says why it does not; every bright claiming `liftOf` is brighter in both
 *  L and ratio than the slot it lifts; and a duplicated hex is a declared one.
 *  Returns one sentence per defect — empty is the passing case. Pure. */
export function frameProblems(rows: SlotRow[], glass: Glass = GLASS, ink: Palette = INK): string[] {
  const out: string[] = [];
  for (const r of rows) {
    if (!/^#[0-9a-fA-F]{6}$/.test(r.hex)) out.push(`slot ${r.slot}: ${r.from} is not a six-digit hex`);
    if (r.ratio < FLOOR && !r.why) {
      out.push(`slot ${r.slot} (${r.from}) reads ${r.ratio.toFixed(2)}:1, under the ${FLOOR}:1 floor, and says no reason`);
    }
    if (r.liftOf !== undefined) {
      const base = rows[r.liftOf];
      if (!base) out.push(`slot ${r.slot} lifts slot ${r.liftOf}, which has no row`);
      else if (!(r.l > base.l)) out.push(`slot ${r.slot} claims to lift slot ${r.liftOf} but L ${r.l.toFixed(3)} does not exceed ${base.l.toFixed(3)}`);
      else if (!(r.ratio > base.ratio)) out.push(`slot ${r.slot} claims to lift slot ${r.liftOf} but reads ${r.ratio.toFixed(2)}:1 against its ${base.ratio.toFixed(2)}:1`);
    }
  }
  const placed = new Set(rows.map((r) => r.source));
  for (const role of IDENTITY_ROLES) {
    if (!placed.has(role) && !UNPLACED.some((u) => u.role === role)) {
      out.push(`identity role ${role} is in no slot and in no drop list — the projection forgot it`);
    }
  }
  for (const u of UNPLACED) {
    if (placed.has(u.role)) out.push(`${u.role} is declared unplaced but occupies a slot`);
    if (!ink[u.role]) out.push(`${u.role} is declared unplaced but the ink table does not hold it`);
  }
  const seen = new Map<string, number>();
  for (const r of rows) {
    const first = seen.get(r.hex.toLowerCase());
    if (first !== undefined && !r.why) out.push(`slot ${r.slot} repeats slot ${first}'s ${r.hex} without saying why`);
    else if (first === undefined) seen.set(r.hex.toLowerCase(), r.slot);
  }
  return out;
}

/** The reading, as a terminal page. `where` names what was measured so the
 *  receipt cannot be mistaken for the ink table's own floor report. */
export function frameText(rows: SlotRow[], glass: Glass = GLASS): string {
  const pad = (s: string | number, n: number): string => String(s).padEnd(n);
  const inkRatio = ratio(glass.ground, glass.ink);
  const out: string[] = [
    `frame: rung ${glass.rung} · ${glass.ground}/${glass.ink} · ${inkRatio.toFixed(2)}:1 · L ${oklchL(glass.ground).toFixed(2)}/${oklchL(glass.ink).toFixed(2)}`,
    `floor: ${FLOOR}:1 (non-text marks; prose is 7) — a slot under it must say why`,
    "",
    "slot  source                 hex       ratio     L",
  ];
  for (const r of rows) {
    const flag = r.ratio < FLOOR ? "  exempt: " + (r.why ?? "UNSTATED") : r.why ? "  " + r.why : "";
    out.push(
      `${String(r.slot).padStart(4)}  ${pad(r.from, 23)}${pad(r.hex, 10)}${pad(`${r.ratio.toFixed(2)}:1`, 10)}${r.l.toFixed(2)}${flag}`,
    );
  }
  out.push("", "outside the frame (a target that has these keys takes them):");
  for (const [k, v] of [
    ["cursor", glass.cursor],
    ["cursorText", glass.cursorText],
    ["selection", glass.selection],
    ["selectionInk", glass.selectionInk],
  ] as const) {
    out.push(`  ${pad(k, 23)}${v}${k === "selectionInk" ? "  (on selection)" : ""}`);
  }
  out.push("", "unplaced — identity hues a 16-slot frame cannot hold:");
  for (const u of UNPLACED) out.push(`  ${pad(u.role, 23)}${INK[u.role]}  ${u.why}`);
  return out.join("\n");
}
