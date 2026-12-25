#!/usr/bin/env bun
/**
 * jump-demo.ts — the menu compositor (index-and-jump, td-9d9981; the
 * three-column table form, td-bdfce0).
 *
 * The menu is a table — slug (content, emphasis) → callsign (address,
 * the registry's durable handle) → number (action, white-bold — type it
 * to jump). The number is a column near the slug, not a distant RHS
 * anchor: the eye scans words, notes the handle, acts on the number
 * sitting right there. The wiring (token + path) hides in each row's
 * HTML comment — the renderer strips it; extractJumps reads it from
 * source. State glyphs nest as a trailing mark on the slug — only
 * deviations wear theirs (style-guide). The one-line form
 * (`slug %%okuda-rhs:NN%%`) remains the pattern for menus without an
 * address column — the renderer's paragraph handler owns it.
 *
 * **The walk reads the registry, not the directory.** It used to
 * `readdir` a date-shaped slice of `briefs/` and name one archived
 * brief by hand; the hand-named file was archived, the date slice
 * emptied, and the demo died on its own entry point (td-da95d2). The
 * registry is the fast index — file, date, status, summary, callsign —
 * so the walk reads rows, resolves no paths, and cannot be killed by an
 * archival. What the demo composes from is what `reg-sync` keeps true.
 *
 * Ephemeral — never registered, never a brief. The environment
 * composing (filesystem as the message bus), not okuda (ADR-020).
 *
 * Usage:
 *   bun scripts/jump-demo.ts          # markdown to stdout
 *   just jump-demo                    # generate + frame in the TUI
 */

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** How many living rows the walk takes. Seven, plus the one archived
 *  rejection below, is EIGHT — the length whose jump tokens are 12–19,
 *  the zero-key-free run (`jumpToken`'s doc). The demo is where a reader
 *  first sees the token column, so it shows the good case. */
export const DEMO_ROWS = 7;

/** A registry row: the fast index, frontmatter truth. Pure data — the
 *  demo composes from these and reads no document. */
export interface Entry {
  file: string;
  date: string;
  status: string;
  summary: string;
  callsign?: string;
}

/** A row with the tier it came from — the wiring's path is
 *  `${tier}/${file}`, so the tier rides on the row rather than being
 *  re-derived at each use. */
export interface MenuEntry extends Entry {
  tier: string;
}

/** Strip the classification prefix a summary may carry (`Brief: …`,
 *  `Debrief: …`) and the numeric stem of an archived slug
 *  (`011-zero-notification-…`). The slug is the descriptive name, not
 *  its classification; the number belongs to the jump token (RHS), not
 *  the slug. Non-stem summaries (with legitimate hyphens like
 *  `code-fence`) pass through untouched. (brief: jump-demo-honesty.) */
export function slugify(title: string): string {
  const stripped = title.replace(/^(brief|decision|debrief|playbook)\s*:\s*/i, "");
  const stem = stripped.match(/^(\d+)-(.+)/);
  if (stem) {
    const words = stem[2]!.replace(/-/g, " ");
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return stripped;
}

/** State glyph for a registry status — the closed lexicon
 *  (style-guide). The default (open/pending/in_progress/done) carries no
 *  glyph: a column of ☐ is decoration, not signal. Only the deviations
 *  earn theirs. (brief: jump-demo-honesty — the state-glyph lie.) */
export function stateGlyph(status: string): string {
  const s = status.toLowerCase();
  if (/rejected/.test(s)) return "\u2717";  // ✗
  if (/parked/.test(s))   return "\u22ee";  // ⋮
  if (/accepted/.test(s)) return "\u2713";  // ✓
  return "";  // the default — bare
}

/** The jump token for a zero-based index: the index-th mixed-digit
 *  number from 12 — doubled pairs are NEVER expressible (the canon,
 *  2026-09-12: 00,11,…,99 are one actuator class, never jumps; an
 *  accessibility rule — zero exceptions). Sequence: 12-21, 23-32,
 *  34-43, … 89-98 — 80 tokens; item 79 → 98, item 80 → three digits
 *  (already out-of-scope; lists that long are the compositor's
 *  concern). The 0 key sits at the opposite end of the number row
 *  from 1; ≤ 8-item lists pay zero 0-key stretches (12-19). (ADR-021,
 *  amended.) */
export function jumpToken(index: number): string {
  let n = 11;
  for (let k = 0; k <= index; k++) {
    n++;
    while (n % 11 === 0) n++; // skip 22, 33, … 99 — the doubled pairs
  }
  return String(n);
}

/** Compose one table row of the menu: slug (content) → callsign
 *  (address) → number (action). The glyph nests as a trailing mark on
 *  the slug — state is a property of content, not a channel. The wiring
 *  (token + path) hides in the row's HTML comment: the renderer strips
 *  it, extractJumps reads it from source. Pure. (td-bdfce0 — the
 *  three-column form; the distant-RHS number was a list-shape failure
 *  the table fixes: the number is a column near the slug, a structure.) */
export function tableRow(slug: string, glyph: string, callsign: string, n: string, file: string): string {
  const cell = slug.replace(/\|/g, "\\|"); // a pipe in the title would break the cell
  const mark = glyph ? ` ${glyph}` : ""; // deviation earns its mark; default bare
  const cs = callsign || ""; // pre-migration doc — empty cell, honest
  return `| *${cell}*${mark} | ${cs} | **${n}** <!-- %%okuda-rhs:${n}%% ${file} --> |`;
}

/** Read a tier registry (JSONL) into rows, tagging each with its tier.
 *  A malformed line is skipped: the demo is ephemeral and must never be
 *  the thing that breaks. Pure-ish (reads one file). */
export function readRegistry(path: string, tier: string): MenuEntry[] {
  const out: MenuEntry[] = [];
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      out.push({ ...(JSON.parse(line) as Entry), tier });
    } catch { /* malformed — skip */ }
  }
  return out;
}

/** The walk: the most recent living briefs, then one archived rejection.
 *
 *  The archived row is the point of the demo, not stale data: it is the
 *  only row that wears ✗, and a glyph table with no deviation cannot
 *  show what a glyph is for. It is found by STATUS in the archive
 *  registry, never by a hand-written path — the hardcoded path is what
 *  the archive moved out from under. Pure-ish (reads two files). */
export function walk(root: string = ROOT): MenuEntry[] {
  const living = readRegistry(join(root, "briefs", "INDEX.jsonl"), "briefs");
  const archived = readRegistry(join(root, ".archive", "briefs", "INDEX.jsonl"), ".archive/briefs")
    .filter((e) => /rejected/i.test(e.status))
    .sort((a, b) => b.date.localeCompare(a.date) || a.file.localeCompare(b.file))
    .slice(0, 1);
  const recent = [...living]
    .sort((a, b) => b.date.localeCompare(a.date) || a.file.localeCompare(b.file))
    .slice(0, DEMO_ROWS);
  return [...recent, ...archived];
}

/** Compose the demo document from rows: title, the three-column table,
 *  and the key that explains the glyphs. Rows keep the walk's order —
 *  the newest first, the rejection last — because the order IS the token
 *  assignment. Pure. */
export function composeMenu(entries: MenuEntry[]): string {
  const lines = ["# Menu — recent briefs", ""];
  lines.push("| Document | Callsign | # |", "|---|---|---|");
  entries.forEach((e, i) => {
    lines.push(
      tableRow(slugify(e.summary), stateGlyph(e.status), e.callsign ?? "", jumpToken(i), `${e.tier}/${e.file}`),
    );
  });
  lines.push("");
  lines.push("---", "", "**Key** — type the number to jump · state glyphs (deviations marked):", "");
  lines.push("no mark — open (the default) · ⋮ parked · ✗ rejected · ✓ accepted (as an ADR)");
  lines.push("");
  return lines.join("\n");
}

if (import.meta.main) {
  console.log(composeMenu(walk()));
}
