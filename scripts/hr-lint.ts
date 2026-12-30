#!/usr/bin/env bun
/**
 * hr-lint.ts — no NEW horizontal rules in prose.
 *
 * A thematic break is the one element in the rendered vocabulary that claims
 * nothing about the document. A heading claims a section, a list claims peers, a
 * table claims columns; a rule claims only that the author paused. It is also the
 * one unreadable element dressed as the readable ones — a bare `────` is the same
 * glyph family as a table's column rule and as the document's terminator rail,
 * distinguished only by width and neighbours (`src/render.ts:1506`, `:762`), which
 * is the *attributable structure* failure in its purest form: an element the page
 * cannot explain.
 *
 * The source is worse over: `---` is a frontmatter fence, a **setext h2
 * underline** (which `src/render.ts` has to neutralise with a pre-pass *because*
 * it is ambiguous), and a thematic break — one token, three parses.
 *
 * **The rule is a ratchet, not a purge.** The corpus carries hundreds of them;
 * retro-fitting history is editorial work this house does not do. So the gate
 * compares each touched document's count against the merge base and fails only on
 * an INCREASE: existing rules are grandfathered by not being disturbed, and
 * removing them is always allowed (the comparison is `after > before`).
 *
 * Frontmatter fences are not horizontal rules and are never counted; a rule
 * inside a fenced code block is content, not a break, and is not counted either.
 * Templates and registers are exempt by path: there a rule is a *delimiter*
 * (`decisions/TEMPLATE.md`, `index.md`, the lexicon's section breaks), and a
 * delimiter is a structural claim, not a pause.
 *
 * Usage:
 *   bun scripts/hr-lint.ts            # the reading (report only)
 *   bun scripts/hr-lint.ts --gate     # exit 1 on any increase
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");

/** Files where a rule is a delimiter rather than a pause. Exempt by path. */
export const DELIMITER_FILES: readonly RegExp[] = [
  /^decisions\/TEMPLATE\.md$/,
  /^index\.md$/,
  /\/index\.md$/,
  /^conceptual-lexicon\.md$/,
  /^&[^/]*\.md$/, // the silo's own page files (&alpha, &briefs, …)
];

/** An HR: three or more of `-`, `*` or `_` on a line of their own, spaces
 *  allowed between (`- - -`). Never a setext underline (that requires preceding
 *  text) and never a fence (the token has no backticks). Pure. */
const RE_HR = /^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;

/** The horizontal-rule lines of a markdown document — frontmatter and fenced
 *  code excluded, because neither is a break. Pure. */
export function hrLines(text: string): number[] {
  const out: number[] = [];
  const lines = text.split("\n");
  let i = 0;
  // Frontmatter: the FIRST `---` fence only, and only at the top of the file.
  if (lines[0]?.trim() === "---") {
    for (i = 1; i < lines.length; i++) if (lines[i]!.trim() === "---") { i++; break; }
  }
  let inFence = false;
  let fence = "";
  for (; i < lines.length; i++) {
    const line = lines[i]!;
    const open = line.match(/^\s*(```+|~~~+)/);
    if (open) {
      if (!inFence) { inFence = true; fence = open[1]![0]!; }
      else if (line.trim().startsWith(fence.repeat(3))) inFence = false;
      continue;
    }
    if (!inFence && RE_HR.test(line)) out.push(i + 1); // 1-based
  }
  return out;
}

/** Is this document a register/template, where a rule is a delimiter? Pure. */
export function isDelimiterFile(path: string): boolean {
  return DELIMITER_FILES.some((re) => re.test(path));
}

export interface Verdict {
  path: string;
  before: number;
  after: number;
}

/** The documents that gained a rule. Pure — the IO is the caller's. */
export function increases(verdicts: Verdict[]): Verdict[] {
  return verdicts.filter((v) => !isDelimiterFile(v.path) && v.after > v.before);
}

/** One `git` call; stdout as text, never a thrown error. */
function git(args: string[]): { ok: boolean; out: string } {
  const r = Bun.spawnSync(["git", ...args], { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
  return { ok: r.exitCode === 0, out: r.stdout.toString() };
}

/** The merge base with the upstream, or HEAD when there is none — so an
 *  unpushed branch is measured against where it forked, and a repo without a
 *  remote still lints its worktree. */
function baseRef(): string {
  const up = git(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"]);
  if (up.ok) {
    const base = git(["merge-base", "HEAD", up.out.trim()]);
    if (base.ok) return base.out.trim();
  }
  return "HEAD";
}

/** **A move is not a disturbance**, so a rename must not read as an addition:
 *  `git show <base>:<new path>` fails for a moved document and its "before" would
 *  be 0, turning a settled brief's one grandfathered rule into a new one. Measured
 *  2026-12-30, the day a brief was archived and the ratchet fired on a line nobody
 *  had written. Follow `-M`'s rename pairs and measure the document it used to be. */
function renamesFrom(base: string): Map<string, string> {
  const out = new Map<string, string>();
  const r = git(["diff", "--name-status", "-M", base]);
  if (!r.ok) return out;
  for (const line of r.out.split("\n")) {
    const [status, from, to] = line.split("\t");
    if (status?.startsWith("R") && from && to) out.set(to, from);
  }
  return out;
}

if (import.meta.main) {
  const gate = process.argv.includes("--gate");
  const base = baseRef();
  // Touched in the unpushed range, and touched in the worktree.
  const files = new Set<string>();
  for (const args of [
    ["diff", "--name-only", `${base}..HEAD`],
    ["diff", "--name-only"],
    ["diff", "--name-only", "--cached"],
  ]) {
    const r = git(args);
    if (!r.ok) continue;
    for (const f of r.out.split("\n")) if (f.trim()) files.add(f.trim());
  }

  const moved = renamesFrom(base);
  const verdicts: Verdict[] = [];
  for (const path of [...files].sort()) {
    if (!path.endsWith(".md")) continue;
    if (isDelimiterFile(path)) continue;
    const atBase = git(["show", `${base}:${moved.get(path) ?? path}`]);
    const before = atBase.ok ? hrLines(atBase.out).length : 0;
    const full = join(ROOT, path);
    const after = existsSync(full) ? hrLines(readFileSync(full, "utf8")).length : 0;
    if (before !== after) verdicts.push({ path, before, after });
  }

  const gained = increases(verdicts);
  const saved = verdicts.filter((v) => v.after < v.before).length;

  if (gained.length === 0) {
    const tail = saved > 0 ? ` (${saved} document(s) removed rules — good)` : "";
    process.stdout.write(`hr-lint: OK — no new horizontal rules in the touched range${tail}\n`);
    process.exit(0);
  }
  for (const v of gained) {
    process.stderr.write(
      `  ${v.path}: ${v.before} → ${v.after} horizontal rule(s)\n`,
    );
  }
  process.stderr.write(
    `hr-lint: FAIL — a thematic break claims nothing a heading cannot.\n` +
      `  If the boundary is real it has a name: use a heading (\`## …\`).\n` +
      `  If it has no name, it is punctuation for the eye, not structure.\n` +
      `  Templates and registers are exempt (a rule there is a delimiter).\n`,
  );
  process.exit(gate ? 1 : 0);
}
