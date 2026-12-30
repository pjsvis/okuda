/**
 * card.ts — which card a measured ground asks for.
 *
 * The palette is two cards, and only one of them can be right on a given glass:
 * the shipped dark card (`src/palettes/okuda.json` roles on
 * `src/palettes/okuda-glass.json`'s ground), and the light card derived from it
 * (`scripts/lightcard.ts`, committed as `src/palettes/okuda-light.json`).
 *
 * **The choice is a measurement, not a threshold** — and the measurement is the
 * one the brief is about: each card's own ink against the ground the host
 * reported, the higher ratio winning. A brightness cut-off (`L < 0.55`) would be
 * a second opinion in the tree, and the house has exactly one place where a pair
 * becomes a number (`src/pair.ts`). On our own ground the dark ink wins and
 * nothing moves; on Apple Terminal's white the light ink wins by a distance, and
 * the card that was 16-of-22 unreadable becomes one deliberate exception
 * (measured 2026-12-29, `briefs/2026-11-05-brief-own-surface.md`).
 *
 * **Read-only, and deliberately so.** Choosing a card writes no byte: a read is
 * not a mutation, so the residue argument that governs *owning* the glass
 * (`ADR-GLASS-INK-073`) does not apply here. Owning is the other half, and it is
 * separable on purpose.
 *
 * **An unreadable ground gets the shipped card.** A reply that parsed to
 * nothing, or a caller that passes junk, must not flip a coin: the default is
 * what the tree shipped, and the `why` says which way the numbers went so the
 * decision is never a mystery.
 *
 * Pure — two committed JSON files, no IO at call time, no clock.
 */

import darkRoles from "./palettes/okuda.json";
import lightCard from "./palettes/okuda-light.json";
import { GLASS, INK } from "./frame";
import { ratio } from "./pair";
import type { Palette } from "./palette";

export interface Card {
  /** Which card this is — the word a receipt and a test can compare. */
  name: "dark" | "light";
  /** The paper the card was derived for. On an inherited glass this is *not*
   *  what the reader sees; it is what the card assumes. */
  ground: string;
  /** The card's ink: the dark card's is the glass's own (`body` ships empty on
   *  purpose), the light card declares one because it must. */
  ink: string;
  /** The roles, to hand to the renderer. `body` stays empty on both cards: the
   *  prose inherits the reader's ink, which is the whole of `ADR-PROSE-MEASURE-071`. */
  palette: Palette;
  /** The receipt: both ratios, and which way they went. */
  why: string;
}

const LIGHT: Card = {
  name: "light",
  ground: lightCard.ground,
  ink: lightCard.ink,
  palette: lightCard.palette as Palette,
  why: "the light card, derived from the dark one",
};

const DARK: Card = {
  name: "dark",
  ground: GLASS.ground,
  ink: GLASS.ink,
  palette: INK as Palette,
  why: "the shipped card",
};

const HEX = /^#[0-9a-f]{6}$/i;

/** **Is this palette a declaration, or just the default?** A caller that passes
 *  the shipped table has declared nothing — it handed on the default — and the
 *  glass is then free to say what the page should be. A caller whose table
 *  differs has made a statement (a principal dimming their own prose,
 *  `--palette dracula`), and a statement is not a default to be measured away.
 *
 *  A comparison rather than a provenance flag: the caller does not have to carry
 *  "was this mine?" through three layers, and the answer is the one that matters
 *  at the point of decision. */
export function isShippedPalette(palette: Palette): boolean {
  const shipped = INK as Record<string, unknown>;
  const given = palette as unknown as Record<string, unknown>;
  const keys = new Set([...Object.keys(shipped), ...Object.keys(given)]);
  for (const k of keys) if (shipped[k] !== given[k]) return false;
  return true;
}

/** The card a measured ground asks for. `ground` is the host's reported
 *  background — a hex, because that is what `parseOscReply` hands on. */
export function cardFor(ground: string): Card {
  if (!HEX.test(ground)) {
    return { ...DARK, why: `unreadable ground ${JSON.stringify(ground)} — the shipped card` };
  }
  const d = ratio(DARK.ink, ground);
  const l = ratio(LIGHT.ink, ground);
  const why = `on ${ground.toLowerCase()}: dark ink ${d.toFixed(2)}:1 vs light ink ${l.toFixed(2)}:1`;
  return d >= l ? { ...DARK, why } : { ...LIGHT, why };
}

/** The shape `src/palettes/okuda-light.json` is committed in, re-exported so a
 *  test can check the file against the module that reads it. */
export type CommittedLightCard = { ground: string; ink: string; palette: Palette };
export const committedLightCard = lightCard as CommittedLightCard;
