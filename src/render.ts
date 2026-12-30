/**
 * render.ts — Bun.markdown custom handlers: grammar → ansi + wrap.
 *
 * Two additional contracts land here (brief 003):
 *  (a) Mermaid fences intercepted pre-render, piped to `mermaid-to-md`
 *      via Bun.spawn, classified into border/arrow/text channels and
 *      coloured per the palette (brief: diagram colour classification).
 *  (b) The table handler applies the uniform presentation layer — loose
 *      rows, no internal pipes, header rule kept, three-channel colour,
 *      alignment preserved, no provenance detection (brief: table policy).
 *
 * Bun.markdown (bun 1.3.8) callbacks are string-in/string-out and
 * post-order (children resolve before parents). Structure moves through
 * the string-tag protocol in grammar.ts (decisions/005): listItem
 * markers are assigned by the `list` handler, nested lists tag their
 * depth, never-wrapped blocks ride in RAW tags.
 */

import { type ColorMode, makeStyler, unwrapStrongSpan } from "./ansi";
import {
  PARSER_OPTIONS,
  RE_CODE_TOKEN,
  RE_DESCRIBED_TOKEN,
  RE_HTML_TAG,
  RE_HTML_BLOCK_TAG,
  RE_HTML_COMMENT,
  RE_MERMAID_TOKEN,
  RE_PB_TAG,
  RE_RHS_TOKEN,
  RE_RHS_WIRE,
  TAG_ITEM,
  TAG_NESTED_CLOSE,
  TAG_PROBE_CLOSE,
  TAG_RAW_CLOSE,
  TAG_RHS_WIRE,
  codeToken,
  describedToken,
  mermaidToken,
  stripTags,
  tagNestedOpen,
  tagProbeOpen,
  tagRawOpen,
} from "./grammar";
import { loadPalette, type Palette } from "./palette";
import {
  displayWidth,
  padCenterDisplay,
  padDisplay,
  padStartDisplay,
} from "./width";
import { stripANSI, elideToWidth } from "./width";
import { wrapANSI } from "./wrap";

/** Left indent for list blocks, inside the content margin (Glow list level_indent). */
const LIST_INDENT = 2;

/** Inline vector paint — strip the token and any comment-wrapped path
 *  from a rendered child string, returning the remaining slug and the
 *  token number for bracket painting. Tolerant of the inline parser's
 *  mangling: the token may arrive with one or two percents per side.
 *  Two token kinds (ADR-031):
 *    - `%okuda-vector:NN%` — live: painted as a badge in the reserved
 *      vector role (the main document's derived jump map made visible).
 *    - `%okuda-rhs:NN%` — legacy (ADR-022, retired): stripped silently,
 *      no badge — the authored numbers are not honored.
 *  The jump map is derived from the *source* (vectors.ts); this only
 *  paints. Returns null when the child carries neither token. Pure. */
function stripVector(children: string): { slug: string; num: string; live: boolean } | null {
  const vec = children.match(/%{1,2}okuda-vector:(\d{1,2})%{1,2}/);
  const legacy = children.match(/%{1,2}okuda-rhs:(\d{1,2})%{1,2}/);
  const m = vec ?? legacy;
  if (!m) return null;
  const slug = children.replace(/%{1,2}okuda-(?:vector|rhs):(\d{1,2})%{1,2}/, "").replace(RE_HTML_TAG, "").replace(RE_HTML_COMMENT, "").trim();
  return { slug, num: m[1]!, live: vec !== null };
}

/** A paragraph that is nothing but an annotated reference: `path \u00a7NN`, or
 *  `\u00a7NN path` when the token was authored before the slug. Anchored at both
 *  ends, so `see path \u00a7NN for the reasoning` stays prose. */
const RE_ADDRESS_LINE = /^(?:\u00a7(\d{1,2})\s+(\S+)|(\S+)\s+\u00a7(\d{1,2}))$/u;

/** Render a paragraph that is only an address, or null when it is prose.
 *
 *  An address ELIDES rather than wraps. `wrapANSI` breaks a long token after a
 *  delimiter — the right call for a URL in a table (BRF-TABLE-GLASS-FIT) — but for
 *  a path it asserts a name that does not exist: measured 2026-10-25, a 60-column
 *  pane rendered the fixture's reference as `…-width-handoff.` / `md \u00a712`,
 *  splitting the extension from the basename and stranding the badge on the last
 *  line. The wrap law decides it: the break IS significant here, so the line is
 *  cut, not re-flowed.
 *
 *  This is the intent the `stripVector` branch in `paragraph` already had and
 *  could never reach — post-order means `text()` runs first and replaces the token
 *  with the painted badge, so no `%okuda-vector:NN%` survives to be matched. The
 *  predicate therefore reads the RENDERED form, and reconstructs the two painted
 *  pieces, because the badge is the actuation point and must survive the cut
 *  whole while the path takes it.
 *
 *  Returns null when the line fits, so a document that already fits keeps its
 *  exact bytes and this cannot regress the common case. */
function addressLine(children: string, ctx: Ctx): string | null {
  const flat = stripANSI(children).trim();
  const m = RE_ADDRESS_LINE.exec(flat);
  if (m === null) return null;
  if (displayWidth(flat) <= ctx.width) return null;
  const badge = m[1] ?? m[4]!;
  const path = m[2] ?? m[3]!;
  // The badge renders as `\u00a7` + digits: one more column than the capture.
  const avail = Math.max(1, ctx.width - badge.length - 2);
  const cut = elideToWidth(path, avail);
  // `text()` paints a whole-token .md path gold; anything else stays plain, so
  // this reconstruction cannot invent a colour the author's render did not have.
  const body = /\.md$/.test(path) ? ctx.styler.role("doc-ref", cut) : cut;
  const mark = ctx.styler.roleBold("vector", `\u00a7${badge}`);
  return (m[1] !== undefined ? `${mark} ${body}` : `${body} ${mark}`) + "\n\n";
}

/** The closed state-glyph vocabulary — lexicon-applied, not author-editable.
 *  The renderer colours a ✓ green because ✓ is in this set, not because
 *  an author can tag arbitrary text green. Extends ADR-015's alert
 *  discipline to the full traffic lamp. ◆ is NOT here — priority, not
 *  state; colouring it would collapse two axes. (brief:
 *  state-glyph-render-path.) */
export const STATE_GLYPH_ROLE: Record<string, keyof Palette> = {
  "\u2713": "state-ok",      // ✓ done/shipped — green
  "\u2610": "state-todo",    // ☐ todo/pending — yellow
  // ⸮ U+2E2E, the irony mark: the one state that is a *comment* on the plan rather
  // than a rung on the lamp — hence aubergine, a shade off the ladder by design
  // (ADR-PROSE-MEASURE-071's neighbour: `BRF-IRONY-MARK`). `⋮` is NOT here any
  // more: the vertical ellipsis means *continues below*, which is elision's
  // meaning, and it is now reserved for the fold (the rent receipts still use the
  // state-parked ROLE for their colour, which is what aubergine is good for).
  "\u2e2e": "state-parked",  // ⸮ parked — ironic, aubergine
  "\u2717": "state-failed",  // ✗ rejected/failed — red (= alert)
};

/** The prose matcher's glyph class, DERIVED from the map above: three copies of
 *  this list existed by 2026-10-27 (the map and two literals), and the brief that
 *  moved the parked mark found that fixing the map silently left `⋮` colouring as a
 *  state it no longer was — an undefined role that took the whole render down. One
 *  source, one class. */
const STATE_GLYPH_RE = new RegExp(
  "(^|\\s)([" + Object.keys(STATE_GLYPH_ROLE).join("") + "])(?=\\s|$)",
  "g",
);

/** If `text` begins with a state glyph (the closed set), colour + bold
 *  that leading glyph via its lexicon role; leave the rest unchanged.
 *  Detects the glyph after any leading ANSI SGR runs (inline-styled
 *  cells may carry SGR before the visible char) and splices the styled
 *  glyph over exactly the glyph — the leading runs are kept (they may
 *  be the enclosing style). The glyph's reset does NOT hand the
 *  enclosing style back for the tail: only the heading handler
 *  re-opens (keepHeading); the list-lead/table-cell tail is a
 *  recorded follow-up. Byte-idempotent: text already painted in
 *  this role (the inline paint got here first) returns unchanged.
 *  Pure; in none mode the colour drops but the weight survives
 *  (roleBold emits SGR 1). */
function styleStateGlyph(text: string, styler: ReturnType<typeof makeStyler>): string {
  if (text === "") return text;
  // Find the first visible char by skipping leading ANSI SGR sequences.
  const stripped = stripANSI(text);
  const first = [...stripped][0];
  if (first === undefined) return text;
  const role = STATE_GLYPH_ROLE[first];
  if (!role) return text;
  // Already painted in this role? The inline text() paint reached the
  // glyph before the list lead / table cell did — once is the lexicon.
  if (text.startsWith(styler.roleBoldOpen(role))) return text;
  // The glyph sits after any leading SGR runs (an enclosing style).
  // Splice over exactly the glyph — its own code-unit length, never one
  // byte at a run boundary: skipping one BYTE at the SGR decapitated
  // the escape and its body leaked as literal `[38;2;…` text while the
  // original glyph stayed (the list-lead fault, 2026-10-02).
  let glyphStart = 0;
  const re = /\x1b\[[0-9;]*m/g;
  for (;;) {
    re.lastIndex = glyphStart;
    const m = re.exec(text);
    if (!m || m.index !== glyphStart) break;
    glyphStart = m.index + m[0].length;
  }
  return text.slice(0, glyphStart) + styler.roleBold(role, first) + text.slice(glyphStart + first.length);
}

export interface RenderOptions {
  width: number;
  palette?: Palette;
  color?: ColorMode;
  /** Override mermaid binary path (default: ~/.local/bin/mermaid-to-md, then $PATH). */
  mermaidBin?: string;
  /** Override chroma binary path (default: $PATH lookup). */
  chromaBin?: string;
  /** Override diagram-describe binary path (default: $PATH lookup) —
   *  the seam a hermetic test needs: with the real binary on PATH the
   *  "absent binary" case would call a local model and hang. */
  describeBin?: string;
  /** Identity header — `silo · callsign · filename` — for the streaming
   *  path, where the destination is unknown and the content must name
   *  itself (BRF-STREAM-IDENTITY-HEADER). Absent segments collapse; none
   *  present → no header, never a placeholder (stdin is anonymous). The
   *  TUI passes nothing: it carries identity in the footer (ADR-020). */
  silo?: string;
  callsign?: string;
  file?: string;
  /** A declared condition's receipt — today the figure-ground pair, shown only
   *  when a pair is declared (`BRF-LAUNCH-CONTRACT` phase 2). It rides the
   *  identity header because it is provenance, not content: what this process
   *  was told, beside where the document came from. Absent → no segment. */
  receipt?: string;
}

// ── Mermaid pipe ─────────────────────────────────────────────────────

const MERMAID_BIN_CANDIDATES = [
  `${process.env.HOME ?? ""}/.local/bin/mermaid-to-md`,
  "mermaid-to-md",
];

/** Run the mermaid binary. Returns the art, or the reason there is none —
 *  the reason reaches the reader, so it must be a fact and not a shrug.
 *
 *  `width` is the canvas the engine lays out to, and it is **okuda's own
 *  budget**, passed on the channel the engine documents:
 *  `mermaid-tui --help` — `-w, --width <N>  Canvas width in columns
 *  (default: $COLUMNS, else 80)` (`mermaid-to-md/src/main.rs:67-70`). The
 *  wrapper accepts no width flag, so the env var is the whole interface, and
 *  it must be set explicitly: an inherited `$COLUMNS` is the *shell's* width
 *  and an absent one is 80, neither of which is the width okuda is drawing
 *  into (BRF-DIAGRAM-WIDTH-HANDOFF). The engine treats it as a hard bound —
 *  a canvas that exceeds it returns `Oversize::Width`
 *  (`mermaid-to-md/src/mermaid.rs:1903`, `:3385`) — so art composed at
 *  okuda's budget fits okuda's budget by construction, and the elision
 *  below becomes a net for a misbehaving engine rather than the normal
 *  path. */
async function spawnMermaid(
  source: string,
  opts: RenderOptions,
  width: number,
): Promise<{ ok: true; out: string } | { ok: false; reason: string }> {
  const candidates = opts.mermaidBin
    ? [opts.mermaidBin]
    : MERMAID_BIN_CANDIDATES;
  let reason = "mermaid-to-md not found";
  for (const bin of candidates) {
    // The art is a function of the DIAGRAM, not the pane (`ADR-PANE-NOT-CANVAS-069`:
    // the canvas is the fixed `LAYOUT_CANVAS`, never the declared width), so a
    // resize cannot change it — and a resize is when recomputing it hurts most.
    // Measured on the twelve-diagram fixture: one render is ~61 ms and ~92% of
    // that is subprocess spawn, so a drag held stale-width content on screen for
    // the whole render and the terminal soft-wrapped it. With the art cached a
    // resize re-render costs the elision only.
    //
    // The binary is part of the key because the tests inject different engines
    // for the same source, and a cache that ignored it would let a working run
    // answer for a deliberately broken one. Successes only: a failure is cheap
    // to retry and must keep failing.
    const key = `${bin}\u0000${source}`;
    const hit = ENGINE_ART_CACHE.get(key);
    if (hit !== undefined) return { ok: true, out: hit };
    try {
      const proc = Bun.spawn([bin], {
        stdin: "pipe",
        stdout: "pipe",
        stderr: "pipe",
        // The engine's canvas. Spread first: `env` replaces the child's
        // whole environment, and the wrapper is a shell script that needs
        // PATH to find `mermaid-tui`.
        env: { ...process.env, COLUMNS: String(width) },
      });
      // Drain both streams before waiting: a child that fills the stderr
      // pipe buffer blocks in write() and the exit is never reached.
      const outP = new Response(proc.stdout).text();
      const errP = new Response(proc.stderr).text();
      proc.stdin.write(source);
      proc.stdin.end();
      const [out, err] = await Promise.all([outP, errP]);
      const code = await proc.exited;
      if (code === 0 && out.trim().length > 0) {
        rememberEngineArt(key, out);
        return { ok: true, out };
      }
      reason = code !== 0
        ? `mermaid-to-md exit ${code}${firstLineOf(err)}`
        : "mermaid-to-md produced no art";
    } catch {
      // No such binary on this candidate — try the next, keep the reason.
      reason = `mermaid-to-md not found (${bin})`;
    }
  }
  return { ok: false, reason };
}

/** The child's first line of stderr, trimmed and prefixed — enough to name
 *  a failure without letting a stack trace into the byte stream. */
function firstLineOf(text: string): string {
  const line = text.trim().split("\n")[0] ?? "";
  return line === "" ? "" : ` · ${line}`;
}

/** The engine's refusal, as it appears in the art fence: `mermaid-to-md`
 *  flattens `too_wide` into the bordered source box and appends this line
 *  (`mermaid-to-md/src/mermaid.rs:3521`), so the hint string is the *only*
 *  channel okuda has for the flag — the playbook's `okuda sees the flag`
 *  claimed a channel that does not exist. One constant, so the coupling is
 *  named once and `DEPENDENCIES.md` is its referent.
 *
 *  Two characters short on purpose: the hint is WRAPPED to the canvas, so the
 *  full sentence `too wide to display` is not a substring at narrow budgets
 *  (it renders as `too wide` / `to display here — open the` / `image…`). The
 *  short phrase is the join, and `RE_SOURCE_BOX` is the anchor that keeps a
 *  node label reading "too wide" from being mistaken for a refusal. */
const ENGINE_TOO_WIDE = "too wide";

/** The engine's other refusal: source it will not draw — an unsupported
 *  family (gantt, pie, mindmap) or `Oversize::Cells`. `fallback()` titles
 *  the box `╭ mermaid: <first word> …╮` (`:3526-3540`); real art never does,
 *  because the title is the fallback's alone. Captures the first word, which
 *  is the type name only when the source opens with one — a fence led by an
 *  `%%{init:…}%%` directive yields `%%{init:`, so the caller gates on the
 *  shape of a word before calling it a type. */
const RE_SOURCE_BOX = /^\u256d mermaid: (\S+)/;
/** A bare identifier — the only shape a Mermaid diagram-type token takes. */
const RE_TYPE_WORD = /^[a-z][A-Za-z0-9]*$/;

/** Display width of the widest art line — the layout's own measurement, and
 *  under BRF-DIAGRAM-WIDTH-HANDOFF's amendment the number the receipt
 *  reports: what widening the pane would buy. */
function artWidth(art: string): number {
  return art.split("\n").reduce((a, l) => Math.max(a, displayWidth(l)), 0);
}

/** Elide one **canvas row** at the glass — and only mark it where there is
 *  something in view to mark.
 *
 *  **A marker sits beside the content it truncates.** A canvas row can be
 *  entirely padding across the visible columns while its content sits far to the
 *  right: `d01` is 241 columns wide, its second and third subgraphs start at
 *  column 176, and at a 60-column budget eight of its thirteen rows are blank in
 *  view. Marking those put a vertical stripe of `…` down the block — a marker
 *  176 columns from the thing it marks, telling the reader nothing they can use,
 *  and *diluting* the marker: a `…` that sometimes means "this line is cut" and
 *  sometimes "this block is cut" stops being trusted for the first meaning. The
 *  block's own receipt (`art elided · needs 241 cols`) already states the loss;
 *  the per-row marker exists to **localise** it, and there is nothing to
 *  localise on a row that is empty in view.
 *
 *  Code fences keep marking every overflowing line, deliberately: a blank row on
 *  a diagram canvas is a fact about the *view* (nothing is drawn there), while a
 *  blank line in a fence would be a claim about the *source* (there is no
 *  statement there) — and that claim would be false. */
export function elideCanvasRow(painted: string, budget: number): string {
  // Judged on the line that will actually be emitted, not on a probe at a
  // marker-free budget: those two differ by the marker's own width, so a row
  // whose only content sat exactly at the cut column passed the probe and then
  // lost that column to the marker — a bare `…` on a row the rule was meant to
  // blank. (Measured on `docs/2026-10-25-test-diagrams.md` at 40 columns: 12
  // such rows, all one column short of the check.) The marker is always the
  // last character of the emission, so removing it and trimming is exact.
  const cut = elideToWidth(painted, budget);
  return stripANSI(cut).replace(/…$/, "").trim() === "" ? "" : cut;
}

/** The canvas every fence is laid out on, in columns.
 *
 *  **Never the pane.** The pane is not an input to layout: making it one is
 *  what made a diagram's *existence* a function of window width, and cost the
 *  document its vertical rhythm (the fixture was 268 / 374 / 431 / 467 lines
 *  at 80 / 100 / 120 / 160 columns under the pane-bound policy). Layout is a
 *  property of the diagram; the pane only decides where to cut.
 *
 *  The number is derived from the engine's own ceiling rather than chosen:
 *  `MAX_NODES` is 128 and its LR layouts spend about 15 columns per node — a
 *  127-node chain lays out at 1929 columns, and a 100-node chain already
 *  refuses a 1024 canvas. 2048 clears every diagram the parser will admit. A
 *  canvas wider than any legal layout is indistinguishable from "no bound at
 *  all", with the one difference that matters: it is a number, so a refusal
 *  can cite it. Cost measured: twelve fences take 16.2 ms at `-w 76` and
 *  16.7 ms at `-w 1024` — spawn dominates, canvas is free.
 *
 *  A canvas this wide also stops the engine's *fallback* from wrapping: the
 *  bordered source box wraps only when its canvas is narrower than its
 *  content (measured, a 272-column source: 29 lines at canvas 64, 25 at
 *  natural width). So one number buys both properties, and the pane never
 *  regains authority over a preformatted block. */
const LAYOUT_CANVAS = 2048;

/** The narrowest glass this renderer will compose for, in columns.
 *
 *  Not a taste, an arithmetic result: a list item is list-indent 2 + nested
 *  shift 2 + marker 2-3 + text, so the indentation stack alone approaches ten
 *  columns before a word is placed. Below twenty there is no composition that is
 *  both inside the glass and readable — measured 2026-10-25, the invariant held
 *  to 12 and failed below it, on indented lines only.
 *
 *  Faced with that, the renderer has three dishonest options (overflow and let the
 *  terminal soft-wrap our bytes; flatten the nesting and lie about the topology;
 *  squeeze the text to one grapheme per line) and one honest one: **say the
 *  number.** So below this width the document is not rendered at all — the frame
 *  becomes one receipt in the same vocabulary as a diagram that cannot fit
 *  (`▸ needs 241 cols · 116 here`): the fact and the requirement, no instruction.
 *
 *  `--width` has refused below 20 since 2026-08; the TUI and the streaming path
 *  did not, which is how a 13-column pane came to render eleven-column prose with
 *  filenames split at their extension. One floor, every door. */
export const MIN_RENDER_WIDTH = 20;

/** Engine output, keyed by binary + source. Bounded, because a viewer outlives
 *  documents.
 *
 *  This exists because `LAYOUT_CANVAS` is constant: the same fence, rendered
 *  again, produces the same art — so the only thing a resize changes is where
 *  okuda elides. Re-spawning per geometry change is what made an aggressive
 *  drag hold stale-width content long enough for the terminal to soft-wrap it.
 *  Successes only; the key carries the binary so an injected engine cannot be
 *  answered by a cached one. */
const ENGINE_ART_CACHE_MAX = 256;
const ENGINE_ART_CACHE = new Map<string, string>();

function rememberEngineArt(key: string, out: string): void {
  if (ENGINE_ART_CACHE.size >= ENGINE_ART_CACHE_MAX) {
    const oldest = ENGINE_ART_CACHE.keys().next().value;
    if (oldest !== undefined) ENGINE_ART_CACHE.delete(oldest);
  }
  ENGINE_ART_CACHE.set(key, out);
}

/** Pipe mermaid source to diagram-describe for a prose description
 *  (BRF-DIAGRAM-DESCRIBE). Same contract as spawnMermaid: source in,
 *  text out. Falls back to empty on missing binary or failure. */
async function spawnDescribe(source: string, opts: RenderOptions): Promise<string> {
  const bin = opts.describeBin ?? "diagram-describe";
  try {
    const proc = Bun.spawn([bin], {
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
    });
    proc.stdin.write(source);
    proc.stdin.end();
    const out = await new Response(proc.stdout).text();
    const code = await proc.exited;
    if (code === 0 && out.trim().length > 0) return out.trim();
  } catch {
    // binary absent or failed — graceful degradation
  }
  return "";
}

/** Extract the ASCII art from the binary's output (the ```text fence). */
export function extractDiagramArt(binaryOutput: string): string {
  const m = binaryOutput.match(/```text\n([\s\S]*?)\n?```/);
  if (!m) return binaryOutput;
  // The binary pads the fence with blank lines — trim them (structural
  // padding, not art content; interior blank lines survive).
  return m[1]!.replace(/^\n+/, "").replace(/\n+$/, "");
}


// ── Diagram colour classification (brief: diagram-colour-classification)
//
// Border: box-drawing rails — structure, they recede.
// Arrow: the Unicode flow glyphs the engine emits (never ASCII ^v><,
// which false-positive on labels like `v2.0` or `x > 5`).
// Text: everything else.

const BORDER_CHARS = new Set(
  "─│┌┐└┘├┤┬┴┼╭╮╰╯╌╍═║╔╗╚╝╠╣╦╩╬".split(""),
);
const ARROW_CHARS = new Set(
  "▲▼◄►▶◁△▽◤◥◣◐◑●×✕".split(""),
);

export type DiagramChannel = "border" | "arrow" | "text";

export function classifyChar(ch: string): DiagramChannel {
  if (BORDER_CHARS.has(ch)) return "border";
  if (ARROW_CHARS.has(ch)) return "arrow";
  return "text";
}

/** Classify an ASCII diagram line into channel runs; colour per palette. */
export function classifyDiagramLine(
  line: string,
  palette: Palette,
  color: ColorMode,
): string {
  if (color === "none") return line;
  let out = "";
  let current: DiagramChannel | null = null;
  let run = "";
  const emitRun = (): void => {
    if (current === null || run === "") return;
    const role =
      current === "border"
        ? "diagram-border"
        : current === "arrow"
          ? "diagram-arrow"
          : "diagram-text";
    out += palette[role] ? colorFg(palette[role], run) : run;
  };
  for (const ch of line) {
    const channel = classifyChar(ch);
    if (channel !== current) {
      emitRun();
      current = channel;
      run = ch;
    } else {
      run += ch;
    }
  }
  emitRun();
  return out;
}

// Local fg helper to avoid importing emitter internals into classification.
function colorFg(hex: string, text: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `\x1b[38;2;${r};${g};${b}m${text}`;
}

// ── Table machinery (brief: table-rendering-policy) ──────────────────

/** The band's cap (BRF-TABLE-LADDER): a table is authored to fit 80 columns
 *  (content 76) and is never drawn wider than 120 (content 116). Past the cap a
 *  table gains air between its columns rather than information, and the eye
 *  crosses more gap to compare two cells. The menu pattern is exempt — its
 *  number is the strong-stop at the visual right edge, which the cap would park
 *  mid-glass (ADR-ROLE-LAYOUT-022). */
export const BAND_CONTENT = 116;

/** Where a token may wrap: after a delimiter a reader already parses as a
 *  separator. A URL or path is therefore not atomic — its floor is the
 *  longest segment between delimiters (BRF-TABLE-GLASS-FIT). */
const RE_BREAK_AFTER = /(?<=[/._@-])/;

interface Cell {
  text: string; // may contain inline ANSI
  align?: "left" | "center" | "right";
  wired?: boolean; // carries jump wiring — the menu-pattern mark (td-b81597)
}
interface TableState {
  headerRows: Cell[][];
  bodyRows: Cell[][];
  row: Cell[];
  rowIsHeader: boolean; // set by th cells; tr reads it (post-order safe)
  active: boolean;
}

function newTableState(): TableState {
  return { headerRows: [], bodyRows: [], row: [], rowIsHeader: false, active: true };
}

// ── Document render ───────────────────────────────────────────────────

/** A diagram fence's outcome. Failed is a named fact, carried as data,
 *  because the placeholder handler cannot invent a diagnosis. */
type DiagramEntry =
  | { art: string; title?: string | null }
  /** The engine drew no diagram: it hands back the source in a box. okuda
   *  discards the box and renders the fence's own source as a code block —
   *  same styling as every other preformatted listing, elided at the glass,
   *  with `why` stated above it. (The box was a third presentation nobody
   *  asked for: a foreign frame, whose title came from the source's first word
   *  — `%%{init:` when a directive led — and which re-flowed its content when
   *  the canvas was narrow.) */
  | { listing: { source: string; why: string }; title?: string | null }
  | { failure: string; title?: string | null };

interface Ctx {
  width: number;
  /** Full terminal width (opts.width), for header chip placement at the
   *  extreme right column. Body wraps at `width` (content); the header chip
   *  eats the 2-col right margin so it sits at the visible right edge. */
  fullWidth: number;
  styler: ReturnType<typeof makeStyler>;
  color: ColorMode;
  palette: Palette;
  table: TableState | null;
  /** Classified art, or the reason there is none. A union, not an empty
   *  string: the renderer has to be able to say WHY a diagram is missing,
   *  and `""` is a verdict with no evidence in it (DBF-OMARCHY-TOOLCHAIN). */
  mermaid: Map<string, DiagramEntry>;
  /** Described diagrams — prose from diagram-describe (BRF-DIAGRAM-DESCRIBE). */
  described: Map<string, { prose: string; title?: string | null }>;
  /** Coloured fence lines keyed by token id (BRF-FENCE-COLOUR). */
  code: Map<string, string[]>;
  /** When set, `list` handlers record structure instead of rendering
   *  (the probe pass — see probeListDepths). */
  listProbe?: (children: string) => string;
  /** Per-list nesting depth from the probe pass, consumed in call order. */
  listDepths?: number[];
  /** Call-order cursor into listDepths (the render pass). */
  listSeq: number;
}

/** Body ink — the ground the roles paint over.
 *
 *  Applied to composed BODY TEXT only: prose, list text, table cells, an
 *  address, a described diagram's sentences. Never to a heading, a fence, the
 *  art, or an aside — each carries its own role and would be repainted at its
 *  resets, which is the noise this helper exists to avoid (hence per-line at
 *  the leaf, not once around a block that may contain a raw one).
 *
 *  `body` ships empty, so this is a no-op by default: the run inherits the
 *  glass's own foreground and the bytes are unchanged from before the role
 *  existed. It becomes a decision only when the principal declares a hex — and
 *  because it is applied as the ENCLOSING run, every inner role hands it back
 *  after its own reset (`ansi.ts` `wrap`), so a `**strong**` inside dimmed prose
 *  stays amber and the tail returns to the body ink. */
const bodyInk = (text: string, ctx: Ctx): string => ctx.styler.role("body", text);

/** Render a closed-grammar markdown document to ANSI lines. */
export async function renderDocument(
  source: string,
  opts: RenderOptions,
): Promise<string> {
  const color = opts.color ?? "truecolor";
  const palette = opts.palette ?? loadPalette();
  const styler = makeStyler(palette, color);

  // Below the declared floor, do not compose: state the requirement. The number
  // leads so it survives the elision a narrower glass forces on the receipt
  // itself — the same fit lesson as the diagram receipt, where `needs 60 cols`
  // had to survive a 26-column pane (BRF-DIAGRAM-WIDTH-HANDOFF).
  if (opts.width < MIN_RENDER_WIDTH) {
    // `⋮`, not `▸`: this is elision, not failure — the same word the diagram
    // receipts use for content withheld with its requirement stated. `▸` sits in
    // the failure class ("no art at all") and would put the pane's narrowness
    // there. The requirement leads, as it does in `needs 241 cols`, because on a
    // 13-column pane the number is the only thing that survives the cut.
    const glyph = styler.roleBold("state-parked", "\u22ee");
    // The NUMBER leads, verb second — the diagram receipt can afford `needs 241
    // cols` because it fires in a 100-column pane; this one fires only below 20,
    // where the verb is the first thing the cut takes and the number is the last
    // thing that can go. `20 cols · 8 here` keeps the contrast that makes it
    // readable as a requirement rather than a report of the pane.
    const note = ` ${MIN_RENDER_WIDTH} cols · ${opts.width} here`;
    return "  " + elideToWidth(`${glyph}${styler.role("muted", note)}`, Math.max(1, opts.width - 2)) + "\n";
  }

  const ctx: Ctx = {
    // Content width reserves a 2-char left + 2-char right margin (Glow
    // Document margin). Wrap, hr, and table-fit all respect this;
    // raw blocks (code/diagrams) elide to the same right edge rather
    // than wrap (ADR-UNIVERSAL-ELISION-050 — the "art is art" gutter
    // exemption repealed).
    // The content width tracks the glass EXACTLY — a floor here is a floor that
    // exceeds the glass at the bottom of the range, and a line wider than the
    // glass is the terminal soft-wrapping okuda's bytes (ADR-004). Measured
    // 2026-10-25: `Math.max(10, width - 4)` emitted 12-column lines into a
    // 10-column terminal, 2735 of them in one document. Declared minimum is 20
    // (what `--width` already refuses below); under that the TUI still renders,
    // best effort, and the glass invariant is not claimed.
    width: Math.max(4, opts.width - 4),
    fullWidth: opts.width,
    styler,
    color,
    palette,
    table: null,
    mermaid: new Map(),
    described: new Map(),
    code: new Map(),
    listSeq: 0,
  };

  // Pre-pass 0: the read boundary tops and tails. A file arrives from a
  // filesystem that has been written by many hands — an editor that adds a
  // final newline, one that does not, a Windows tool that emits CRLF, an
  // exporter that leaves a BOM, a generator with trailing slack, a paste with
  // leading blank lines. **None of that is content**, and the renderer is the
  // only party that can normalise it without asking anyone to edit a file.
  //
  // Measured 2026-10-25: every one of those hazards already renders identically
  // to its clean equivalent — Bun's parser normalises line endings per CommonMark
  // (a line ending is LF, CR, or CRLF) and swallows a BOM, `finalize` trims the
  // head and tail. `tests/render.test.ts` pins the equivalence, because "it
  // works" and "it is meant to work" are different states and only one of them
  // survives a dependency bump.
  //
  // Consequence, and the reason this comment lives here rather than in a lint:
  // **a file's ending is not a property this renderer requires.** A corpus rule
  // about trailing newlines polices bytes with no consumer — and the store of
  // files that violate it is mostly frozen history, so such a rule can only ever
  // record permanent debt. Own the read instead; tolerate the input.
  // (Whitespace that carries MEANING is untouched: two trailing spaces are a
  // CommonMark hard break, and indentation decides fences, lists and code.)
  //
  // Pre-pass 1: elide YAML front matter (document-start `---\n…\n---`).
  // CommonMark parses this as setext h2 (the keys promoted to a heading)
  // because the closing `---` is an h2 underline. Front matter is provenance,
  // not content — elide entirely (foxtrot oscar on the setext trap).
  const source1 = stripFrontMatter(source);

  // Pre-pass 2: neutralise mid-document setext headings. A `---` (or `***`,
  // `___`) line directly under non-blank text is a setext h2 underline, not
  // a thematic break. Headers use hashes (gravitas, not underlines); insert
  // a blank line before the rule so Bun.markdown sees a paragraph + hr.
  const source1b = stripMarkupOutsideCode(source1);
  const source2 = neutraliseSetext(source1b);

  // Pre-pass 2.5: inline math glyphs (BRF-MATH-GLYPHS). It runs on the
  // SOURCE, not in the `text` handler the brief named: a probe on bun
  // 1.4.0 shows fenced and codespan content is delivered to `text`
  // BEFORE its own handler sees it (`text: "$\\Delta t$ fence"` then
  // `code: …`), so a handler-level pass would translate inside code
  // however it was placed. Scanning fences and code spans here makes
  // the exemption structural instead of hopeful.
  // A span the pass DECLINES is marked in the source register, the way an
  // inline codespan is drawn (ADR-MATH-GRAMMAR-076, *honest*): the `$`
  // delimiters are a receipt only to a reader who knows LaTeX, and in a table
  // cell the declined span is usually the longest line, so the elision ladder
  // eats the tokens that were doing the reporting. `styler.codespan` is the
  // existing register — no new colour role — and its RESET lands inside the
  // enclosing run, which the styler's wrap re-opens (td-1dec86).
  // The vector weight. `styler.bold` is identity under NO_COLOR, and weight is
  // the *only* marker a vector has — so this borrows `roleBold`'s stance (the
  // weight channel survives) rather than `bold`'s (attributes are colour-only).
  const weight = (t: string): string => (styler.mode === "none" ? `\x1b[1m${t}\x1b[0m` : styler.bold(t));
  const source2a = applyMathGlyphs(source2, (span) => styler.codespan(span), weight, opts.symbols === "plain");

  // Pre-pass 3: intercept mermaid fences → pipe to binary → placeholder tokens.
  const source3 = await interceptMermaid(source2a, opts, ctx);

  // Pre-pass 3.5: intercept tagged code fences → chroma → placeholder
  // tokens (BRF-FENCE-COLOUR). Runs after mermaid so its fences are already
  // gone; only a *successful* colour buys a token — unknown tags, absent
  // binary, and none mode leave the fence in place for `code()`, so those
  // paths are byte-identical to yesterday by construction.
  const source4 = await interceptCode(source3, opts, ctx);

  // Pre-pass 4 (structural probe): each list's nesting depth. Post-order
  // callbacks mean a nested list renders before its parent fires — depth
  // (top-down) can't reach it in one pass. The probe renders once with
  // list handlers swapped for identity tags; parents' children name their
  // descendants, giving the containment chain. The render pass then draws
  // depths from it in identical call order (same source, same parser —
  // deterministic sequence).
  ctx.listDepths = probeListDepths(source4, ctx);
  ctx.listSeq = 0;

  const rendered = Bun.markdown.render(source4, handlers(ctx), {
    ...PARSER_OPTIONS,
  }).replace(/\n+$/, "\n\n"); // terminator wants exactly one blank line above

  // Block terminator — the render's bottom (candidate B of the
  // 2026-08-27 four-way probe). Two chips bookend a muted rule: the
  // LHS chip mirrors the H1 badge's column (subdued — muted, not
  // heading-coloured, so it orients without declaring depth; the badge
  // encodes level, the terminator encodes *exit*), the RHS chip mirrors
  // the heading chip's cell. The eye, trained by the H1 badge on the
  // left, lands on the muted LHS chip on scroll and reads "closed" —
  // no false promise of more to read. Completes the diagonal (heading
  // blue top+LHS, muted RHS+footer) and closes the frame a bare rule
  // cannot — a separator that doubles as a terminator terminates
  // nothing. Emitted by the renderer, never authored: every document
  // ends, so termination is a property of rendering (the TUI's closer
  // is the Gloam footer, its own frame — the terminator belongs to the
  // streaming canvas). none-mode parity via the styler: plain `─` rail,
  // plain `█` chips.
  let out = rendered;
  if (stripTags(rendered).trim() !== "") {
    const rail = ctx.width - 4; // chip + space + rail + space + chip = width
    out = rendered + styler.headingChip() + " " + styler.rule(rail) + " " + styler.headingChip() + "\n";
  }
  const body = finalize(out, ctx.styler);
  // Identity header (BRF-STREAM-IDENTITY-HEADER): where the destination is
  // unknown — a pipe, a page, a pin array, an agent's context — the content
  // names itself. One line, a blank, the body: the blank is the separator
  // that survives every medium, and the muted colour (provenance, not alarm)
  // is a bonus on the glass. Absent segments collapse; none present → no
  // header at all, never a placeholder. Emitted downstream of the caller's
  // `scanReferences`, so the header's own callsign never re-enters the map.
  const identity = [opts.silo, opts.callsign, opts.file, opts.receipt].filter(
    (s): s is string => typeof s === "string" && s !== "",
  );
  if (identity.length === 0) return body;
  // The one generated line in the document — the author cannot shorten a
  // filename, and a callsign is what it is. So it elides at the content budget
  // like every other receipt (ADR-UNIVERSAL-ELISION-050), at the same right
  // edge as the prose (`ctx.width`, the margin is not part of the budget).
  // Found by the glass invariant below: at a declared width of 40 this line
  // rendered 42 columns and the terminal soft-wrapped it — a generated line is
  // no more entitled to wrap than an authored one.
  const named = elideToWidth(styler.role("muted", identity.join(" \u00b7 ")), ctx.width);
  // The blank under the identity line is the HEADER's separator, written here and
  // owned here. It used to be the document's own leading blank line, borrowed:
  // when that line was removed (2026-12-25 — breathing room is a surface's, not a
  // document's) the header would have run straight into its first block.
  return "  " + named + "\n\n" + body;
}

/**
 * Render once with probe list handlers to map each list call to its
 * nesting depth. Each probe call wraps its (already-rendered) children
 * in a PB tag; a parent's children therefore name every descendant list.
 * The nearest LATER call containing tag i is i's immediate parent
 * (post-order: ancestors fire after descendants; the minimum index beats
 * every grandparent). Depth = ancestor-chain length. Probe output is
 * discarded — only the depth map survives.
 */
function probeListDepths(source: string, ctx: Ctx): number[] {
  const RE_PB_ALL = new RegExp(RE_PB_TAG.source, "g");
  const contained: number[][] = [];
  ctx.listProbe = (children: string): string => {
    const id = contained.length;
    contained.push([...children.matchAll(RE_PB_ALL)].map((m) => Number(m[1])));
    return tagProbeOpen(id) + children + TAG_PROBE_CLOSE;
  };
  try {
    Bun.markdown.render(source, handlers(ctx), { ...PARSER_OPTIONS });
  } finally {
    ctx.listProbe = undefined;
    // The probe runs every handler, not just `list` — table handlers can
    // mutate ctx.table. A well-formed table self-resets (the `table`
    // handler sets ctx.table = null), but a malformed unclosed table would
    // leave stale state for the render pass to inherit via ensureTable.
    // Reset here so probe state never leaks into the render pass.
    ctx.table = null;
  }

  const parentOf = new Array<number>(contained.length).fill(-1);
  for (let j = 0; j < contained.length; j++) {
    for (const id of contained[j]!) {
      if (parentOf[id] === -1) parentOf[id] = j; // first (nearest) wins
    }
  }
  const depths = new Array<number>(contained.length).fill(-1);
  const depthOf = (i: number): number => {
    if (depths[i] !== -1) return depths[i]!;
    const p = parentOf[i]!;
    return (depths[i] = p === -1 ? 0 : depthOf(p) + 1);
  };
  for (let i = 0; i < contained.length; i++) depthOf(i);
  return depths;
}

/**
 * Strip YAML front matter from document start: `^---\n…\n---\n`.
 * Elided entirely — provenance is not content. (Glow strips it silently;
 * okuda's position is the same: front matter is for tools, not readers.)
 */
function stripFrontMatter(source: string): string {
  const m = source.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  return m ? source.slice(m[0].length) : source;
}

/**
 * A line is a thematic-break rule if it is ONLY 3+ of `-`, `*`, or `_`,
 * optionally with 1-3 leading spaces and trailing spaces/tabs.
 * (CommonMark thematic break form — the same characters that, when directly
 * under non-blank text, double as a setext h2 underline.)
 */
function isThematicBreakLine(line: string): boolean {
  const s = line.replace(/[ \t]+$/, ""); // trailing ws
  if (s.length < 3) return false;
  const c = s[0];
  if (c !== "-" && c !== "*" && c !== "_") return false;
  return [...s].every((ch) => ch === c);
}

/**
 * A line is a setext h1 underline if it is ONLY 1+ `=`, optionally with
 * trailing spaces/tabs. (No leading-space form per CommonMark.) `===` has no
 * alternate valid meaning in okuda's grammar — it is setext-only, so it is
 * stripped; the text above becomes a plain paragraph.
 */
function isSetextH1Line(line: string): boolean {
  const s = line.replace(/[ \t]+$/, "");
  if (s.length < 1) return false;
  return [...s].every((ch) => ch === "=");
}

/**
 * Neutralise setext headings, *outside* fenced code blocks. Headers use `#`
 * only — gravitas, not underlines. Two cases:
 *
 *  - h2 underline (`---`/`***`/`___` under non-blank text): the line is also a
 *    valid thematic break, so insert a blank line before it → Bun.markdown
 *    parses it as hr (the operator's "`---` is a horizontal line").
 *  - h1 underline (`===` under non-blank text): `=` has no alternate meaning,
 *    so strip the line; the text above becomes a plain paragraph.
 */
function neutraliseSetext(source: string): string {
  const lines = source.split("\n");
  let inFence = false;
  let fence = "";
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i];
    // Toggle fenced-code state (``` or ~~~). Must run for line 0 too —
    // a document may open with a code fence.
    const open = cur.match(/^( {0,3})(`{3,}|~{3,})/);
    if (open && (fence === "" || open[2][0] === fence[0])) {
      inFence = !inFence;
      fence = inFence ? open[2][0] : "";
      continue;
    }
    if (inFence) continue;
    if (i === 0) continue; // no previous line to form a setext pair
    if (lines[i - 1].trim() === "") continue;
    if (isThematicBreakLine(cur)) {
      lines.splice(i, 0, "");
      i++; // skip the inserted blank line
    } else if (isSetextH1Line(cur)) {
      lines.splice(i, 1); // strip the `===` underline
      i--; // re-examine this index (next line shifted up)
    }
  }
  return lines.join("\n");
}

/** Replace mermaid fences with placeholder tokens; stash classified art
 *  or prose descriptions. The `describe` tag routes to diagram-describe
 *  instead of mermaid-to-md (BRF-DIAGRAM-DESCRIBE). */
async function interceptMermaid(
  source: string,
  opts: RenderOptions,
  ctx: Ctx,
): Promise<string> {
  interface FenceEntry {
    code: string;
    title: string | null;
    described: boolean;
  }
  const fences: FenceEntry[] = [];
  const src = source.replace(
    /(^|\n)```mermaid( describe)?\n([\s\S]*?)\n?```/g,
    (_m, lead: string, tag: string | undefined, code: string) => {
      const described = tag != null; // " describe" → true
      let title: string | null = null;
      const firstNl = code.indexOf("\n");
      const firstLine = firstNl === -1 ? code : code.slice(0, firstNl);
      const tm = firstLine.match(/^title:\s*(.+?)\s*$/);
      if (tm) {
        title = tm[1]!;
        code = firstNl === -1 ? "" : code.slice(firstNl + 1);
      }
      fences.push({ code, title, described });
      // described diagrams use a different token type so the paragraph
      // handler can route them to the prose renderer.
      const id = String(fences.length - 1);
      return `${lead}${described ? describedToken(id) : mermaidToken(id)}`;
    },
  );
  if (fences.length === 0) return src;

  // Run all pipes in parallel — mermaid-to-md and diagram-describe.
  const results = await Promise.all(
    fences.map(async (f) => {
      if (f.described) {
        const prose = await spawnDescribe(f.code, opts);
        if (prose === "") return null;
        return { described: true, prose, title: f.title };
      }
      const r = await spawnMermaid(f.code, opts, LAYOUT_CANVAS);
      if (!r.ok) return { described: false, failure: r.reason, title: f.title };
      const art = extractDiagramArt(r.out);
      // No art came back: the engine drew nothing and handed the source in a
      // box. The box is discarded and the fence's own source is rendered as a
      // code block, with the reason stated above it — one presentation for
      // every preformatted listing (`ADR-PANE-NOT-CANVAS-069`), and the reason
      // is whichever of the two it actually was.
      const box = art.match(RE_SOURCE_BOX);
      if (box) {
        const type = RE_TYPE_WORD.test(box[1]!) ? box[1] : null;
        const why = art.includes(ENGINE_TOO_WIDE)
          ? `the engine will not lay it out at ${LAYOUT_CANVAS} cols`
          : type
            ? `${type} not drawn by the engine`
            : "not drawn by the engine";
        return { described: false, listing: { source: f.code, why }, title: f.title };
      }
      return { described: false, art, title: f.title };
    }),
  );
  for (const [i, entry] of results.entries()) {
    if (entry === null) continue;
    if (entry.described) {
      ctx.described.set(String(i), { prose: entry.prose!, title: entry.title });
    } else if (entry.failure !== undefined) {
      ctx.mermaid.set(String(i), { failure: entry.failure, title: entry.title });
    } else if (entry.listing !== undefined) {
      ctx.mermaid.set(String(i), { listing: entry.listing, title: entry.title });
    } else {
      ctx.mermaid.set(String(i), { art: entry.art!, title: entry.title });
    }
  }
  return src;
}

// ── Chroma pipe (BRF-FENCE-COLOUR) ───────────────────────────────────

/** The extensions a cited address may carry.
 *
 *  Corpus-derived and closed — the MATH_GLYPHS rule, applied to paths: an entry
 *  arrives with grep evidence, never with anticipation. Measured 2026-10-28 over
 *  this repo's own citations: ts 166, md 127, rs 12, sh 5, py 1. The same sweep's
 *  false positives were version strings (`v1.2:3`) and ports (`host:8080`) — so
 *  the list is closed rather than `[a-z]+`, and an unfamiliar extension shows up
 *  as prose until someone has cited it. Append-only on evidence.
 *
 *  **The address is the path; the line is prose** (`ADR-LINE-IS-PROSE-078`,
 *  reversing the 2026-10-28 widening). A line number is a copy of a fact that
 *  lives in the file, and code is edited far more often than documents are — so
 *  the copy's half-life is one edit above it. Measured 2026-10-30: three citations
 *  written in a single session were stale within the hour, and of the corpus
 *  citations that name a symbol beside their address, 11% still land on it (5 of 46).
 *  The gold therefore stops at the extension: `src/render.ts` is the affordance, and
 *  `:274` is plain prose — a hint from the author, visibly not a promise from the
 *  tool.
 *
 *  Exported because the jump wiring reads the same list rather than a second one
 *  (the one-list rule outlives the coordinate it was written for): the paint and
 *  the actuator must agree about which strings are addresses. Read it through
 *  `matchAll`, which clones the regex — the shared `lastIndex` of a `/g` literal
 *  is why this is not to be used with `.test`/`.exec` across modules.
 *
 *  **The leading dot is part of the address**: a hidden tier is a real tier, and
 *  `.archive/briefs/x.md` is cited in the corpus as written. The first class
 *  carries `.` so the match starts at the dot rather than one character in — the
 *  old `\b[\w]` start turned every hidden path into a silently wrong one
 *  (`archive/briefs/x.md`), which gilded a path that does not resolve and wired
 *  a jump that cannot land. */
export const RE_CITED_PATH = /[\w.][\w/.-]*\.(?:ts|md|rs|sh|py)\b/g;

/** A fence tag we will forward: one conservative word (ts, c++, c#,
 * objective-c). Anything else is not a language claim. */
const RE_FENCE_TAG = /^[A-Za-z0-9][A-Za-z0-9_+#.-]*$/;

/** chroma's alias table, parsed once per process from `chroma --list`.
 * Why a table at all: chroma never rejects an unknown --lexer — it falls
 * back to plaintext, colours it white, and exits 0 with empty stderr.
 * "An unknown tag renders as today" is reachable only by knowing the
 * table. The cache holds *successful* probes only, so an absent binary
 * is retried per render (cheap) and never poisons a later one. */
let chromaAliases: Set<string> | undefined;

async function getChromaAliases(bin: string): Promise<Set<string> | null> {
  if (chromaAliases !== undefined) return chromaAliases;
  try {
    const proc = Bun.spawn([bin, "--list"], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
    });
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    const set = new Set<string>();
    for (const m of out.matchAll(/^ {4}aliases:[ \t]*([^\n]*)$/gm)) {
      for (const a of m[1]!.split(/\s+/)) if (a) set.add(a);
    }
    if (set.size > 0) chromaAliases = set;
    return set.size > 0 ? set : null;
  } catch {
    return null;
  }
}

/** Pipe one fence through chroma — `--formatter terminal16 --style
 * monokai`: 16-colour class codes, the terminal's palette supplies the
 * hues. BRF-FENCE-COLOUR's one rule holds: the tool classifies, the
 * terminal themes. The style is the emphasis *map* — which token class
 * lands in which slot (monokai quantised: loud cyan keywords, yellow
 * function names, full-white identifiers, blue comments — 94, the one
 * hand-patch, see below) — while the
 * hues themselves stay the terminal's; no TrueColor, no 256, no hex.
 * The default style was measured out: swapoff quantises identifiers —
 * the bulk of every fence — to ANSI-white 37, gray on every dark
 * terminal, so most of the code was the dimmest text on screen.
 * Dracula quantises to yellow-everything (pastels have no 16-slot
 * equivalents) — the probe refuted it.
 *
 * The hand-patch (td-3e6d24, measured at the glass): monokai lands
 * comments on class 90 (bright black — the dimmest slot on every dark
 * terminal, unreadable there, the same register as the chrome footer's
 * muted #445566). The emphasis map is ours to choose, so the comment
 * class is remapped 90 → 94: the one free bright slot in monokai's map
 * (96 keywords, 97 identifiers, 93 functions, 91 operators, 33
 * numbers, 37 strings). Probes refuted the alternatives — 37 collides
 * with strings, 92/95 shout past identifiers, 34 is the dark-on-dark
 * trap, and every stock style that brightens comments (vim, doom-one,
 * github-dark) does it by dropping identifiers to dim 37, the exact
 * failure the default was measured out of. The hues stay the
 * terminal's; only the slot assignment changes. Returns null on any
 * failure — absent binary, dead pipe, empty output. */
async function spawnChroma(
  bin: string,
  tag: string,
  code: string,
): Promise<string | null> {
  try {
    const proc = Bun.spawn(
      [bin, "--formatter", "terminal16", "--style", "monokai", "--lexer", tag],
      { stdin: "pipe", stdout: "pipe", stderr: "pipe" },
    );
    proc.stdin.write(code);
    proc.stdin.end();
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    // The hand-patch: monokai's comment class 90 → 94 (doc block above).
    const body = out.replace(/\n$/, "").replace(/\x1b\[90m/g, "\x1b[94m");
    return body.trim() === "" ? null : body;
  } catch {
    return null;
  }
}

/** Pre-pass 3.5: tagged, non-mermaid fences → chroma → tokens. The
 * mermaid shape exactly: handlers are sync, the pipe is not, so colour
 * is bought before the parse and `code()` never sees a fence it must
 * colour. Only a *successful* pipe buys a token — the fence otherwise
 * stays in the source and renders through `code()` as always, so the
 * unknown-tag, absent-binary, and none-mode paths are byte-identical to
 * yesterday by construction, not by imitation. */
async function interceptCode(
  source: string,
  opts: RenderOptions,
  ctx: Ctx,
): Promise<string> {
  if ((opts.color ?? "truecolor") === "none") return source;
  const bin = opts.chromaBin ?? "chroma";
  const aliases = await getChromaAliases(bin);
  if (!aliases) return source;
  // CommonMark close discipline: a closing fence is its own line
  // (`\n?```[ \t]*(?=\n|$)` — the close may end the document, and a
  // trailing newline is eaten as before, keeping the pinned chroma
  // bytes). Without the EOL lookahead the lazy match closes at the
  // first ``` anywhere — mid-line included — so a source file that
  // *contains* a fence-shaped regex (e.g. `/^\s*(```|~~~)/` in
  // src/vectors.ts, rendered via wrapWholeFile) truncated the fence at
  // its own fence-detector and the tail of the file fell out of the
  // code path into prose: doc comments whitened, ` * ` lines became
  // bullets, `**bold**` styled (td-3e6d24 glass session).
  const re = /(^|\n)```([^\n`]*)\n([\s\S]*?)\n?```[ \t]*(?=\n|$)/g;
  const found: { tag: string; code: string; valid: boolean }[] = [];
  for (const m of source.matchAll(re)) {
    // The info string's first word is the tag; the rest is ignored
    // (`js title=...` is still js). lowercase — chroma's aliases are.
    const tag = (m[2] ?? "").trim().split(/\s+/)[0]!.toLowerCase();
    const valid = tag !== "mermaid" && RE_FENCE_TAG.test(tag) && aliases.has(tag);
    found.push({ tag, code: m[3] ?? "", valid });
  }
  if (!found.some((f) => f.valid)) return source;
  const arts = await Promise.all(
    found.map((f) => (f.valid ? spawnChroma(bin, f.tag, f.code) : null)),
  );
  let i = 0;
  return source.replace(re, (m, lead: string) => {
    const art = arts[i++];
    if (art === null || art === undefined) return m;
    ctx.code.set(String(ctx.code.size), art.split("\n"));
    return `${lead}${codeToken(String(ctx.code.size - 1))}`;
  });
}

/** The coloured fence block: chroma's lines with `code()`'s RAW
 * protection, indent, and elision — but no `codeLine` wrap. chroma's
 * class codes ARE the styling; layering the palette's code colour over
 * them would fight the terminal's palette for the same bytes.
 *
 * The budget is `ctx.width - 2`, not `ctx.width`: this function adds a
 * 2-column indent and `finalize` adds a 2-column document margin, so eliding at
 * the content width puts the line at `ctx.width + 4` — the terminal's LAST
 * column, holding the `…`, where the terminal soft-wraps what okuda emits (the
 * one thing it must never do). Prose stops at `width - 2`; so does this. */
function codeBlockLines(lines: string[], ctx: Ctx): string {
  const open = tagRawOpen("code");
  // Paint before eliding: an unpainted `%okuda-vector:NN%` is 17 columns wide,
  // and elision can cut it mid-token, leaving a fragment the finalize pass can
  // no longer match. Painting first shrinks it to `§NN` and the cut lands
  // somewhere honest.
  const body = lines.map((l) =>
    l.trim() === "" ? "" : "  " + elideToWidth(paintCodeVectors(l, ctx.styler), ctx.width - 2));
  return `${open}${body.join("\n")}${TAG_RAW_CLOSE}\n\n`;
}

/** Whole-file rendering (BRF-FENCE-COLOUR P2): a code file is a
 * one-fence document. Input normalisation at the source boundary — the
 * extension becomes the fence tag, and chroma's alias table does the
 * mapping (we own no map). No text is invented or merged: the file IS
 * the fence, so this is normalisation, not compositing. Markdown stays
 * itself; extensionless and dotless files pass through untouched. */
/** Would `wrapWholeFile` fence this file? The same test, named once so a
 *  caller can branch on "is this a code file" without duplicating it. */
export function isWholeFileFence(file: string): boolean {
  if (/\.markdown$/i.test(file) || /\.md$/i.test(file)) return false;
  const dot = file.lastIndexOf(".");
  if (dot <= 0) return false;
  return RE_FENCE_TAG.test(file.slice(dot + 1).toLowerCase());
}

export function wrapWholeFile(file: string, text: string): string {
  if (!isWholeFileFence(file)) return text;
  const tag = file.slice(file.lastIndexOf(".") + 1).toLowerCase();
  return `\`\`\`${tag}\n${text.replace(/\n+$/, "")}\n\`\`\`\n`;
}

/** Comment spans of a code file, as a predicate over source offsets:
 *  `//`, `#`, and `/* *\/`. Line-based and language-agnostic —
 *  over-approximates (a `#` in a string counts as a comment; `//` after a
 *  scheme colon does not). Used to restrict reference discovery to comment
 *  prose, because code is verbatim and a string literal is data
 *  (BRF-CODE-SILCROWS). Pure. */
export function commentRegions(text: string): (pos: number) => boolean {
  const spans: Array<[number, number]> = [];
  let pos = 0;
  let inBlock = false;
  for (const line of text.split("\n")) {
    const lineEnd = pos + line.length;
    if (inBlock) {
      const close = line.indexOf("*/");
      spans.push([pos, close < 0 ? lineEnd : pos + close]);
      if (close >= 0) inBlock = false;
    } else {
      let start = -1;
      let block = false;
      for (const tok of ["//", "#", "/*"]) {
        let p = line.indexOf(tok);
        while (p >= 0 && tok === "//" && p > 0 && line[p - 1] === ":") p = line.indexOf(tok, p + 1);
        if (p >= 0 && (start < 0 || p < start)) {
          start = p;
          block = tok === "/*";
        }
      }
      if (start >= 0) {
        const rest = line.slice(start);
        const close = rest.indexOf("*/");
        if (block && close < 0) {
          spans.push([pos + start, lineEnd]);
          inBlock = true;
        } else if (block) {
          spans.push([pos + start, pos + start + close]);
        } else {
          spans.push([pos + start, lineEnd]);
        }
      }
    }
    pos = lineEnd + 1;
  }
  return (p) => spans.some(([a, b]) => p >= a && p < b);
}

/** The discovery regions for a file's source: a code file's comments, or
 *  `undefined` for markdown prose (BRF-CODE-SILCROWS). One composition, so
 *  the streaming render and the TUI cannot drift — the lesson the silcrow
 *  gate already learned ("one composition", `makeSilcrowGate`). */
export function regionsForFile(
  file: string | null | undefined,
  text: string,
): ((pos: number) => boolean) | undefined {
  return file && isWholeFileFence(file) ? commentRegions(text) : undefined;
}

/** Build the Bun.markdown handler set. */
function handlers(ctx: Ctx): Record<string, (children: string, meta?: any) => string | null> {
  const { styler, width } = ctx;

  const wrapBlock = (text: string, indent = ""): string[] =>
    wrapANSI(text, {
      width,
      indent,
      firstIndent: "",
    });

  return {
    heading(children: string, meta: { level: number }) {
      const level = meta?.level ?? 1;
      // Glow way: `#`×level marker + heading colour on every level.
      // (ADR-007: H4+ no longer collapses; the marker count is the level.)
      // The marker is badged: bg = fg = heading colour → a solid colour
      // block the width of the level (LCARS tab). The glyph stays in the
      // stream for NO_COLOR parity (strip escapes → `## Heading` as before).
      //
      // RHS chip (brief: right-edge LCARS tab): a solid heading-coloured
      // block (bg=fg=heading on `█`), constant 1 cell, at the RHS edge of
      // the text (the content boundary = body's right margin). The chip is
      // the H1 unit — a fixed reference the LHS badge is measured against
      // (LHS encodes depth by growing; RHS references it by staying
      // constant). Same visual language as the H1 LHS badge.
      //
      // **bg=fg-on-a-glyph is an assumption about compositing, not a paint.**
      // It was written as "renders reliably (the badge proves it)" — which is
      // circular, and measured wrong on 2026-12-30: `just paint-probe` in the Rex
      // app answered glyph-vanish NO with all three background depths ok, so a
      // glyph in its own colour does *not* always vanish. The cause was found in
      // Rex's own settings: **`Improve text contrast` rewrites the text colour**,
      // and with it on the badge reads as a bar with marks; with
      // `Force theme palette for text` off (the switch that gates it) the badge is
      // flat again. So the assumption fails against a *contrast floor*, not against
      // the terminal — the same lever this house has a letter out to Ghostty about.
      // Deliberate
      // non-fix: a space would be immune, and would also spend a property every
      // other host keeps — selecting a heading copies `## Heading`, because the
      // glyph is in the stream. The badge keeps the marks on such a host rather
      // than take the glyph out of everyone else's clipboard.
      //
      // Headers wrap at `width-2`:
      // one column reserved for the gap that keeps the text off the chip, one
      // for the chip itself. Every line (the bar form) bounds the reflow.
      //
      // The wrapped continuation lines REPAINT the badge rather than sitting
      // in blank indent, so the LHS rail runs the full height of a wrapped
      // heading and matches the RHS chip's bar. A renderer-layer choice: the
      // source is one heading; the continuous rail is what the glass shows.
      // Under NO_COLOR the repaint is the literal `#` — mode parity holds.
      const markers = "#".repeat(level);
      const badgeW = markers.length + 1; // badge + the space after it
      const indent = " ".repeat(badgeW);
      const wrapW = width - 2;
      // Guest paints (silcrows, doc-refs, state glyphs) close with a full
      // The re-open that used to live here (`keepHeading`, td-290433) moved into
      // the styler's `wrap` on 2026-10-27 (td-1dec86): every role now hands the
      // enclosing style back after an inner reset, so headings are no longer the
      // only place that survives a guest. Doing both double-emits the open SGR.
      // Bun pre-renders inline formatting (e.g. `**text**`) into
      // ANSI-coloured children — strong/emphasis colours leak into the
      // heading. stripANSI removes all of it, then we re-apply guest
      // paint colours for the known guest types (vectors, state glyphs)
      // so they survive. The heading role owns the run; guests borrow
      // and hand back via keepHeading (td-290433 / BRF-HEADING-ANSI-STRIP).
      let clean = stripANSI(stripComments(children));
      // Re-apply vector paint: §NN → vector-coloured §NN
      clean = clean.replace(/§(\d+)/g, (_m, n: string) =>
        styler.roleBold("vector", `\u00a7${n}`));
      // Re-apply state-glyph paint: standalone state glyphs
      clean = clean.replace(
        STATE_GLYPH_RE,
        (_whole, pre: string, g: string) =>
          pre + styler.roleBold(STATE_GLYPH_ROLE[g]!, g),
      );
      const lines = wrapANSI(markers + " " + clean, { width: wrapW, indent });
      return (
        lines
          // The text of each row, from the row's own shape: the first fragment
          // carries the marker glyphs, the rest carry the blank indent
          // (badgeW cells) that the badge is repainted over.
          .map((l) => (l.startsWith(markers) ? l.slice(markers.length) : " " + l.slice(badgeW)))
          // **A row with no text is not a row.** When the heading's first word
          // overflows, the wrapper flushes a line holding only the marker
          // (`wrapANSI("# …", {width: 54})` → `["#", "  …"]`), and rendering it
          // gave a blank line wearing BOTH blobs — the LHS badge and the RHS
          // chip enclosing nothing (reported 2026-12-25). Dropped rather than
          // emitted: a heading is a block of text, not a frame for an empty row.
          .filter((text) => text.trim() !== "")
          .map((text) => {
            const body = styler.headingBadge(markers) +
              styler.roleBold("heading", text);
            // wrapW + the gap column + the chip = `width`; the gap guarantees
            // the text never butts against the chip on a full line.
            return padDisplay(body, wrapW) + " " + styler.headingChip();
          })
          .join("\n") + "\n\n"
      );
    },

    paragraph(children: string) {
      // Code placeholder paragraph → the chroma-painted fence
      // (BRF-FENCE-COLOUR: the same resolution shape as mermaid below).
      const c = children.trim().match(RE_CODE_TOKEN);
      if (c) {
        const lines = ctx.code.get(c[1]!);
        if (lines !== undefined) return codeBlockLines(lines, ctx);
        return ""; // tokenised then dropped — unreachable by construction
      }
      // Mermaid placeholder paragraph → the classified ASCII block, or the
      // receipt for why there is none. Silence here was the defect: a
      // wrapper that crashed became a blank line, and one session was spent
      // finding that out (DBF-OMARCHY-TOOLCHAIN).
      const m = children.trim().match(RE_MERMAID_TOKEN);
      if (m) {
        const entry = ctx.mermaid.get(m[1]!);
        if (entry === undefined) return ""; // no fence captured for this token
        if ("failure" in entry) {
          return diagramReceipt(
            `diagram unavailable \u00b7 ${entry.failure}`,
            ctx,
            entry.title,
          );
        }
        if ("listing" in entry) {
          return diagramListingBlock(entry.listing.source, entry.listing.why, ctx, entry.title);
        }
        return diagramBlock(entry.art, ctx, entry.title);
      }
      // Described diagram placeholder → prose block (BRF-DIAGRAM-DESCRIBE).
      const d = children.trim().match(RE_DESCRIBED_TOKEN);
      if (d) {
        const entry = ctx.described.get(d[1]!);
        if (entry !== undefined) return describedBlock(entry.prose, ctx, entry.title);
        return "";
      }
      // Inline vector paint: strip the token; live vectors paint a
      // bracketed badge in the reserved vector role, right after the
      // slug — no layout assumptions, the badge travels with the text
      // (ADR-026 paint direction). Legacy tokens strip silently (ADR-031:
      // the authored numbers are not honored).
      const v = stripVector(children);
      if (v) {
        if (!v.live) return bodyInk(wrapBlock(stripComments(v.slug)).join("\n"), ctx) + "\n\n";
        const badge = `\u00a7${v.num}`;
        const slugLines = wrapBlock(stripComments(v.slug));
        const avail = Math.max(width - 2 - badge.length - 1, 8);
        const body = elideToWidth(slugLines.join(" "), avail);
        return bodyInk(body, ctx) + " " + styler.roleBold("vector", badge) + "\n\n";
      }
      // An address is not prose: it elides, keeping the badge whole. (The
      // predicate reads the RENDERED form — `text()` has already painted the
      // token into `\u00a7NN` by the time a post-order parent sees it, which is why
      // `stripVector`'s paragraph branch below never fires.)
      const address = addressLine(children, ctx);
      if (address !== null) return bodyInk(address, ctx);
      const lines = wrapBlock(stripComments(children));
      return bodyInk(lines.join("\n"), ctx) + "\n\n";
    },

    text(children: string) {
      // A table cell's jump wiring (whole-comment RHS form) survives as
      // the wire tag — the td handler consumes it as the menu-pattern
      // mark; residuals are swept by stripTags at finalize. (td-b81597.)
      if (RE_RHS_WIRE.test(children)) return TAG_RHS_WIRE;
      let out = stripComments(children);
      // Vector markers (ADR-031) — table cells route through here, not
      // the paragraph handler: live tokens paint as rose silcrows, legacy
      // tokens strip silently (retired, not honored).
      out = out.replace(/%{1,2}okuda-vector:(\d{1,2})%{1,2}/g, (_m, n: string) =>
        " " + styler.roleBold("vector", `§${n}`));
      out = out.replace(/%{1,2}okuda-(?:vector|rhs):\d{1,2}%{1,2}/g, "");
      // Bare path tokens in prose are affordances, not provenance
      // (amended 2026-09-12 — the 2026-08-28 gloaming called them far by
      // location; the test is by function). An actable path lifts to
      // the doc-ref gold: visible, subordinate to the rose vector
      // paint — the silcrow is the actuation point, the path is the
      // address. Type it in the search and it resolves.
      //
      // Amended 2026-10-28 (ADR-ADDRESS-NOT-COORDINATE-074): the address may
      // carry its line — `src/render.ts:274`, `a.rs:1123-1142` — and the whole
      // token paints as ONE affordance, because a citation half in the register
      // and half in plain prose is neither actable nor a lie you can see. The
      // coordinate is dereferenced, never rendered: no gutters (ADR-074).
      //
      //
      // KNOWN GAP (td-a11y-ish, filed the same day): this runs pre-order on the
      // text node, so a citation inside a codespan is painted too — the codespan
      // handler has not wrapped it yet. Making backticks an opt-out means moving
      // the paint to a pass that runs after the inline spans are composed, which
      // is a design decision about wrap order, not a patch.
      out = out.replace(RE_CITED_PATH, (m) => styler.role("doc-ref", m));
      // A standalone state glyph colours in prose — the vocabulary's
      // "colour + bold" intent applies wherever the glyph appears as a
      // glyph (standalone, not embedded). The lexicon is consistent
      // everywhere. (brief: state-glyph-vocab.)
      out = out.replace(
        STATE_GLYPH_RE,
        (_whole, pre: string, g: string) =>
          pre + styler.roleBold(STATE_GLYPH_ROLE[g]!, g),
      );
      // The L§AB wordmark — the § rubricated (rose, the vector role),
      // LA and B in context colour. A literal-string glyph ligature:
      // the renderer kerns the wordmark, the source stays clean. The
      // mystery logo — the colour appears at render time, by
      // recognition, not by syntax. (L§AB — Leith Scriptorium & Bond.)
      out = out.replace(/L§AB/g, (m) =>
        "L" + styler.roleBold("vector", "§") + "AB");
      // The GLöam wordmark — the BÖC move: the metal umlaut exists only
      // at render time. The source stays clean ("GLoam"/"Gloam"); the
      // terminal shows the canonical GLöam, the ö rubricated in the
      // vector rose (the wordmark channel, §'s role — recognition, not
      // syntax, the mystery-logo pattern, second of its name). The
      // lowercase Scots word ("gloam", the gloaming) is the word, not
      // the name — it stays plain, and the launcher command (lowercase
      // `gloam`) is the word in corpus codespans too: never touched, in
      // prose or code. Like L§AB, this fires inside codespans as
      // well — accepted: the capitalized form never appears in code in
      // the corpus, only in prose mentions. Precomposed U+00F6: width
      // 1; the combining diaeresis would lie to displayWidth.
      out = out.replace(/GLoam|Gloam/g, () =>
        "GL" + styler.roleBold("vector", "\u00f6") + "am");
      return out;
    },

    strong(children: string) {
      // A digits-only strong run is a menu's jump token — white bold,
      // not the amber strong colour. The number is the content; bold is
      // the affordance. No chip, no token, no private-use marker: the
      // compositor emits plain `**01**`, extractJumps reads it from source,
      // the renderer colours it. (brief: index-and-jump — the chip that
      // retired.)
      if (/^\d{1,3}$/.test(children)) return styler.bold(children);
      return styler.roleBold("strong", children);
    },
    emphasis(children: string) {
      // ***bold italic*** nests as emphasis(strong(text)) post-order (Bun
      // resolves children first; emphasis is the outer handler). Glow
      // renders the combo in the EMPHASIS colour, not strong's — so detect
      // a pure strong child and re-emit as one combined SGR. Otherwise a
      // normal italic span. (The reverse nest **_x_** falls through; rare.)
      const strongInner = unwrapStrongSpan(children, ctx.palette);
      if (strongInner !== null) return styler.roleBoldItalic("emphasis", strongInner);
      return styler.roleItalic("emphasis", children);
    },
    strikethrough(children: string) {
      return styler.strike(children);
    },
    codespan(children: string) {
      return styler.codespan(children);
    },

    link(children: string, meta: { href: string }) {
      return styler.link(children, meta?.href ?? "");
    },
    image(_children: string, meta: { alt?: string; src?: string }) {
      // Grammar: images rejected — alt text as [image: alt]. Bun 1.3.8
      // delivers the alt as children, not meta.
      return styler.role("muted", `[image: ${_children || meta?.alt || ""}]`);
    },

    html() {
      return null; // Raw HTML blocks stripped silently.
    },

    hr() {
      return styler.rule(width) + "\n\n";
    },

    code(children: string) {
      // Fenced code (mermaid never reaches here — pre-pass). Never
      // wrapped — elided (td-b81597, closing ADR-004's fence exception:
      // "overflow ugly by design" was the lesser evil when wrapping was
      // the only alternative; elision is crueler and more useful). Each
      // line is hard-truncated with `…` at the cut — the terminal never
      // soft-wraps what okuda emits (a wrapped code line is one line
      // pretending to be two).
      //
      // Budget: `width - 2`. The arithmetic this line used to carry —
      // handler indent 2 + finalize margin 2 + ctx.width — resolves to
      // exactly the terminal width, which is not a budget but the boundary:
      // the last column then holds the `…`, and the terminal wraps it onto
      // the next line. The old comment stated that result as the intent.
      // Eliding two columns short of it stops the fence where prose stops,
      // at `width - 2`, `…` at the cut and the glass untouched. (Dogfood
      // find, 2026-10-07: the showcase's fences wrapped their marker at 60
      // columns and nowhere else, because elision fires only on a line that
      // exceeds the budget.)
      const body = children.replace(/\n$/, "");
      const open = tagRawOpen("code");
      const lines = body
        .split("\n")
        .map((l) =>
          l.trim() === "" ? "" : styler.codeLine("  " + elideToWidth(paintCodeVectors(l, styler), width - 2)));
      return `${open}${lines.join("\n")}${TAG_RAW_CLOSE}\n\n`;
    },

    blockquote(children: string) {
      return quoteBlock(children, ctx);
    },

    // List items emit a placeholder; the `list` handler assigns markers
    // (bun 1.3.8 passes no listItem metadata — decisions/005).
    listItem(children: string) {
      // Inline vector paint for list items too — the same badge, no
      // layout math; the token used to leak raw from this handler.
      const v = stripVector(children);
      if (v) {
        if (!v.live) return TAG_ITEM + v.slug;
        return TAG_ITEM + v.slug + " " + styler.roleBold("vector", `\u00a7${v.num}`);
      }
      return TAG_ITEM + children;
    },

    list(children: string, meta: { ordered: boolean; start?: number }) {
      if (ctx.listProbe) return ctx.listProbe(children);
      return renderList(children, meta, ctx);
    },

    // ── Table uniform presentation layer ──
    // th/td classify the section (post-order: tr fires before thead, so
    // thead/tbody handlers can't switch sections — cells carry the flag).
    th(children: string, meta: { align?: "left" | "center" | "right" }) {
      const t = ensureTable(ctx);
      t.rowIsHeader = true;
      t.row.push({ text: children, align: meta?.align });
      return "";
    },
    td(children: string, meta: { align?: "left" | "center" | "right" }) {
      const t = ensureTable(ctx);
      t.rowIsHeader = false;
      // Consume the wire tag: the cell is marked wired (menu pattern),
      // the tag never flows further. (td-b81597.)
      const wired = children.includes(TAG_RHS_WIRE);
      t.row.push({
        text: wired ? children.split(TAG_RHS_WIRE).join("").trim() : children,
        align: meta?.align,
        wired,
      });
      return "";
    },
    tr(_children: string) {
      const t = ensureTable(ctx);
      const target = t.rowIsHeader ? t.headerRows : t.bodyRows;
      target.push(t.row);
      t.row = [];
      return "";
    },
    thead(_children: string) {
      return "";
    },
    tbody(_children: string) {
      return "";
    },
    table(_children: string) {
      const t = ctx.table;
      ctx.table = null;
      return t ? renderTable(t, ctx) : "";
    },
  };
}

function ensureTable(ctx: Ctx): TableState {
  if (!ctx.table) ctx.table = newTableState();
  return ctx.table;
}

/** Comments only. Real HTML *elements* are removed by the pre-pass, where the
 *  renderer still knows which bytes are code (pre-pass 2.4) — a handler cannot
 *  know, because Bun delivers fenced and codespan content to `text` before its
 *  own handler sees it. Stripping tags here as well would delete a tag the
 *  author put in a code span on purpose, which is how a decision record lost
 *  the two tags it was about (td-110cf6). */
function stripComments(s: string): string {
  return s.replace(RE_HTML_COMMENT, "");
}

/** Pre-pass 2.4 — real HTML where it is markup: prose, and never code.
 *
 *  Two exemptions, both structural for the reason above: a fence state machine
 *  and a backtick split. A code span (or a fence) is verbatim by CommonMark, so
 *  `<details>` inside backticks is text the author meant to show — and in
 *  `decisions/081` it is the *subject* of the decision. Comments are left for
 *  the handlers, because the table menu wiring must be recognised before it is
 *  swept (`RE_RHS_WIRE`, ADR-RIGHT-ANCHORED-022). */
export function stripMarkupOutsideCode(source: string): string {
  if (!source.includes("<")) return source;
  const lines = source.split("\n");
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (fence === null) {
      const open = RE_FENCE_OPEN.exec(line);
      if (open) {
        fence = open[1]!;
        continue;
      }
      lines[i] = markupOutsideCodeSpans(line);
    } else if (closesFence(line, fence)) {
      fence = null;
    }
  }
  return lines.join("\n");
}

/** The line half of pre-pass 2.4: element tags in prose, code spans untouched. */
function markupOutsideCodeSpans(line: string): string {
  let out = "";
  let last = 0;
  for (const m of line.matchAll(/`+[^`]*`+/g)) {
    const at = m.index ?? 0;
    out += stripInlineTags(line.slice(last, at), last === 0) + m[0];
    last = at + m[0].length;
  }
  return out + stripInlineTags(line.slice(last), last === 0);
}

/** Inline tags go; a block-level tag that opens the line stays, because the
 *  parser dismisses the block whole and stripping the tag first would leave its
 *  text standing (`RE_HTML_BLOCK_TAG`). */
function stripInlineTags(seg: string, atLineStart: boolean): string {
  return seg.replace(RE_HTML_TAG, (tag: string, offset: number) => {
    const opensBlock = atLineStart && seg.slice(0, offset).trim() === "" && RE_HTML_BLOCK_TAG.test(tag);
    return opensBlock ? tag : "";
  });
}

// ── Inline math glyphs (BRF-MATH-GLYPHS) ─────────────────────────────

/** The closed vocabulary: LaTeX token → Unicode. Corpus-derived and
 *  append-only, like the conceptual lexicon — an entry arrives with grep
 *  evidence, never with anticipation, and rows are **ranked on relations**
 *  (`ADR-MATH-GRAMMAR-076`): a token that blocks a span carrying `=`, `≫`,
 *  `∝`, `≈` or `∼` is taken before one that blocks a unit. `\ge` is the one
 *  deliberate mirror (`\le` is evidenced; symmetry, not scope creep).
 *  `\text{X}`, `\frac{X}{Y}`, `\vec{X}` and `\dot{X}` are rewrites rather
 *  than glyphs: syntax dropped or moved, not a character substituted. `\vec`
 *  moved further — its output is *weight*, not a character (see its row).
 *
 *  Exported for the width contract in `tests/math-glyphs.test.ts` — the
 *  table is the assertion, not a copy of it. */
export const MATH_GLYPHS: ReadonlyArray<readonly [string, string]> = [
  ["\\alpha", "α"],
  ["\\Delta", "Δ"],
  ["\\epsilon", "ε"],
  ["\\in", "∈"],
  ["\\le", "≤"],
  ["\\ge", "≥"],
  ["\\neq", "≠"],
  ["\\to", "→"],
  ["\\rightarrow", "→"],
  ["\\times", "×"],
  ["\\S", "§"],
  ["\\dots", "…"],
  ["\\text", ""], // \text{X} → X (the braces go with the rewrite)
  ["\\frac", ""], // \frac{X}{Y} → X/Y
  ["{,}", ","],
  ["--", "–"],
  ["\\_", "_"],
  // ── Greek (2026-10-30) ─────────────────────────────────────────────
  // Evidence: `docs/2026-10-30-server-blades-in-space.md` for all but the
  // last two; `\zeta` comes from five tracked spans and `\pi` is the ADR's
  // regression case — `$e^{i\pi}+1=0$` rendered literally at 17 rows, which
  // is the whole reason this tranche exists. The rest of the alphabet
  // arrives with its own evidence: `\lambda`, `\phi`, `\omega` are one line
  // each on the day a span needs them.
  ["\\pi", "π"],
  ["\\mu", "μ"],
  ["\\sigma", "σ"],
  ["\\rho", "ρ"],
  ["\\tau", "τ"],
  ["\\theta", "θ"],
  ["\\Omega", "Ω"],
  ["\\zeta", "ζ"],
  // ── Operators and relations ─────────────────────────────────────────
  // Ranked on relation spans blocked, per the ADR: `\vec` 5/5, `\sum` 5/4,
  // `\approx` 4/4 in the tracked corpus at the time of the tranche.
  ["\\sum", "∑"],
  ["\\approx", "≈"],
  ["\\gg", "≫"],
  ["\\propto", "∝"],
  ["\\sim", "∼"],
  ["\\pm", "±"],
  ["\\cdot", "·"],
  ["\\circ", "°"],
  ["\\longrightarrow", "⟶"],
  ["\\%", "%"],
  // A function name is a glyph of several columns: it measures what it
  // spells, and the one-column rule below is about *characters*, not cells.
  // `\cos`, `\tan`, `\log`, `\ln` arrive unprompted when a span wants them.
  ["\\sin", "sin"],
  // Accents. The command is consumed with its braces and the mark rides the
  // operand, so `\dot{m}` is one column rather than two: the second gate
  // rejects a surviving `\dot`, which is what makes the braces mandatory.
  //
  ["\\dot", "\u0307"],
  // `\vec` is recognised with an EMPTY substitution, like `\text` and `\frac`:
  // it is a rewrite, and its output is *weight* rather than a character. The
  // arrow it used to emit is gone, and that is a measurement (2026-11-04):
  // U+20D7 COMBINING RIGHT ARROW ABOVE exists in exactly one of eight monospaced
  // faces measured (JuliaMono; not DejaVu, not Menlo, not Noto, not
  // JetBrainsMono, not Fira Code). A combining mark cannot be borrowed from a
  // fallback — it positions only over a base in the *same* font — so on every
  // other face the arrow rode beside the `g` as a spacing glyph, occupying a cell
  // okuda had counted as zero. **ISO 80000-2 sets vectors in bold**: no codepoint,
  // one column by construction, and it survives NO_COLOR because the weight
  // channel already does.
  ["\\vec", ""],
];

const MATH_LOOKUP = new Map(MATH_GLYPHS);
/** The entries whose command must not survive the rewrite pass. */
export const MATH_REWRITE_ONLY = new Set(["\\text", "\\frac", "\\vec", "\\dot"]);
/** Commands whose trailing space is a space the eye wants: a relation or
 *  an operator reads wrong welded to its operand (`\le 10` → `≤ 10`,
 *  `W \times H` → `W × H`). Every other command is a *glyph*, and the
 *  space after it is the terminator that ends the command name — LaTeX's
 *  own rule, and the whole difference between `Δt` and the `Δ t` this
 *  pass first emitted. */
const MATH_SPACED = new Set([
  "\\le",
  "\\ge",
  "\\neq",
  "\\in",
  "\\to",
  "\\rightarrow",
  "\\times",
  "\\approx",
  "\\gg",
  "\\propto",
  "\\sim",
  "\\longrightarrow",
  "\\pm",
  "\\cdot",
  // A function name is a word, so its trailing space is the word gap: `\sin x`
  // is not `sinx`. Greek and operators stay out — their space is a terminator.
  "\\sin",
]);
/** The output forms of MATH_SPACED — the glyphs whose gap the reader needs.
 *  Derived from the set rather than written twice, so the two cannot drift. */
const MATH_GAP_WORDS: readonly string[] = [...MATH_SPACED].map(
  (cmd) => MATH_LOOKUP.get(cmd) ?? cmd,
);
/** Relations and operators the author typed as literal characters, which never
 *  passed through the table: `=` and `-` and `,` are as load-bearing as `∈`
 *  and `≫` when the eye has to find where one term stops. A gap is kept beside
 *  them, never inserted — `a+b` stays tight because the author wrote it tight. */
const MATH_GAP_CHARS = new Set("=<>+-×÷·±,≤≥≠≈∝∼≫→⟶∈");

/** Whitespace inside a math span is SYNTAX, not content: in LaTeX it ends a
 *  command name and typesets as nothing. Keeping it made the gaps arbitrary —
 *  `\Delta \rho g L^2` rendered `Δ ρg L²`, a gap where the author typed two
 *  commands and none where they typed a command and an operand. So a run is
 *  removed unless a gap word sits on one side of it: relations and operators
 *  keep their single space, everything else closes up. A space is never
 *  invented, only kept or dropped. */
function stripMathSpace(s: string): string {
  return s.replace(/\s+/g, (run: string, offset: number, whole: string) => {
    const start = offset + run.length;
    const endsWithGap =
      MATH_GAP_CHARS.has(whole[offset - 1] ?? "") ||
      MATH_GAP_WORDS.some((w) => whole.slice(Math.max(0, offset - w.length), offset) === w);
    const startsWithGap =
      MATH_GAP_CHARS.has(whole[start] ?? "") ||
      MATH_GAP_WORDS.some((w) => whole.startsWith(w, start));
    return endsWithGap || startsWithGap ? " " : "";
  });
}

/** Any backslash token: a command (`\alpha`) or an escape (`\_`). */
const RE_MATH_ESCAPE = /\\[A-Za-z]+|\\[^A-Za-z]/g;
const RE_HAS_ESCAPE = /\\[A-Za-z]|\\[^A-Za-z]/;
/** A command name, an optional single space, and the operand character
 *  that space was terminating — the one place a terminator space can be
 *  removed. The substitution happens in this same pass: removing the
 *  space first re-forms the command (`\Delta t` → `\Deltat`, a command
 *  nobody wrote), which is how this pass first shipped wrong. */
const RE_MATH_TERMINATED = /(\\[A-Za-z]+)( ?)(?=[A-Za-z0-9])/g;
/** The remaining substitutable tokens — `[A-Za-z]+` is greedy, so
 *  `\times` cannot be pre-empted by a shorter sibling, and `\to` cannot
 *  be either. The non-letter escape is general (`\%`, `\_`, and whatever
 *  joins the table next): gate 1 has already established that every escape
 *  in the span is in the table, so matching the class is safe and a named
 *  list here would be the copy that drifts — `\%` sat unsubstituted behind
 *  a `\\_`-only alternative until the 2026-10-30 tranche. */
const RE_MATH_TOKEN = /\\[A-Za-z]+|\\[^A-Za-z]|\{,\}|--/g;
/** Script digits — the one prettiness that costs no meaning, because the
 *  mapping is TOTAL over its domain: a numeral has a superscript and a
 *  subscript form (U+2070/U+00B9/U+00B2/U+00B3/U+2074–2079, U+2080–2089) and
 *  every one of them measures one column. Letters do not: `ₘ ₐ ₓ` exist, so
 *  `_{max}` is tempting, but `b c d f g j q w y z` have no subscript form, and
 *  a partial alphabet works on the first equation and fails on the fourth —
 *  a failure that reads as a rendering bug rather than as a policy. So digits
 *  only, and an expression (`^{n}`, `_{max}`) stays as written.
 *
 *  The lookbehind keeps an escaped underline out of it: `\_2` is a literal
 *  underscore in prose, not a subscript, and the token pass has not yet
 *  dissolved the backslash at this point in the chain. */
const MATH_SUP: Readonly<Record<string, string>> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
  "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻",
};
const MATH_SUB: Readonly<Record<string, string>> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
  "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
};
/** A script is one braced run or one bare token (LaTeX binds a single token,
 *  so `a^23` is a² then 3, and this must not swallow the 3). */
const RE_MATH_SCRIPT = /(?<!\\)([\^_])(?:\{([^{}]*)\}|(-?\d))/g;
function mathScript(whole: string, kind: string, braced?: string, bare?: string): string {
  const body = braced ?? bare ?? "";
  const table = kind === "^" ? MATH_SUP : MATH_SUB;
  const total = kind === "^" ? /^-?\d+$/ : /^\d+$/;
  if (!total.test(body)) return whole; // letters, expressions, a negative subscript
  return [...body].map((c) => table[c]!).join("");
}

/** A fraction side, allowing ONE level of nesting — `\frac{x}{I_{\text{max}}}`
 *  is a fraction whose denominator is a symbol with a subscript, and the flat
 *  `[^{}]*` made it unparseable, so the whole span fell back to literal. */
const FRAC_SIDE = String.raw`((?:[^{}]|\{[^{}]*\})*)`;
const RE_MATH_FRAC = new RegExp(String.raw`\\frac\{${FRAC_SIDE}\}\{${FRAC_SIDE}\}`, "g");
/** Why a fraction needs brackets at all: `\frac{3\mu}{2R^3}` flattened to
 *  `3μ/2R^3` reads as `(3μ/2)·R^3` under left-associativity, so the equation
 *  was only true for a reader who already knew the physics. LaTeX's grouping
 *  is total; a linear form must restore it (ADR-MATH-GRAMMAR-076,
 *  *meaning-preserving*). Bracketing is the cheap direction of error: extra
 *  brackets are noise, missing ones are a wrong relation.
 *
 *  The two sides are not symmetric, which is the whole subtlety. A *term* is
 *  anything with no loose operator (space, `+ - = < > · × * / ,`, a group, a
 *  command): a numerator only needs one of those to be safe, since nothing
 *  divides it from the left. A denominator also needs to be a single
 *  *factor* — `2R^3` is two factors (2 and R^3) and `a/2R` continues
 *  multiplying outside the fraction, so a product gets brackets even though
 *  it contains no loose operator. Juxtaposition is the trap: it binds
 *  tighter than nothing and looser than the slash. */
const RE_MATH_TERM = /^[^\s+\-=<>·×*/\\,()]+$/;
const RE_MATH_FACTOR = /^(?:\d+(?:\.\d+)?|[^\s+\-=<>·×*/\\,()\d^_]+)(?:[\^_](?:\{[^{}]*\}|[-\d]+|[A-Za-z][A-Za-z0-9]*))?$/;
function balancedParens(s: string): boolean {
  let depth = 0;
  for (const c of s) {
    if (c === "(") depth++;
    else if (c === ")") depth--;
    if (depth < 0) return false;
  }
  return depth === 0;
}
function fracSide(side: string, numerator: boolean): string {
  // Already a group, and balanced: it brackets itself.
  if (/^\(.*\)$/.test(side) && balancedParens(side)) return side;
  if (!RE_MATH_TERM.test(side)) return `(${side})`;
  if (!numerator && !RE_MATH_FACTOR.test(side)) return `(${side})`;
  return side;
}
const RE_MATH_TEXT = /\\text\{([^{}]*)\}/g;
/** Groups whose whitespace is the AUTHOR's, not syntax: a `\text{}` body and
 *  an escaped `\_` (a literal underscore in prose, not a subscript operator).
 *  Masked while whitespace is stripped, restored before the rewrites. */
const RE_MATH_PROTECT = /\\text\{[^{}]*\}|\s*\\_\s*/g;
const MATH_MASK = "\u0001";
const RE_MATH_MASK = /\u0001(\d+)\u0001/g;
/** The accents: braces mandatory, mark appended to the operand. */
/** A word script needs no braces: the caret or the underscore already marks
 *  it, so `\tau_{gg}` is `τ_gg` and `I_{\text{max}}` is `I_max`. Two cases keep
 *  their braces, and both are the same reason — the braces are a *delimiter*
 *  there: a body that is not a bare word (`x^{n+1}`), and a letter or digit
 *  immediately after the closing brace, because `A_{rad}T^4` without them is
 *  `A_radT⁴`, a subscript nobody wrote. A single character is its own
 *  delimiter, which is what lets `77^{\circ}` become `77^°`.
 *
 *  Runs after the `\text` rewrite (so the body is a word rather than a
 *  command) and after the digit scripts (so numerals never reach it). */
const RE_MATH_WORD_SCRIPT = /([\^_])\{([^\s{}]|[A-Za-z][A-Za-z0-9]*)\}(?![A-Za-z0-9])/g;
/** `^{\circ}` is the DEGREE SIGN, not a superscripted composition operator:
 *  `77^\circ\text{C}` means 77 °C, and `77^°C` says the same thing with one
 *  less syntax. Only the superscripted form — a bare `\circ` stays a glyph,
 *  since composition (`f \circ g`) is a different meaning we have no evidence
 *  for and must not flatten into a degree. */
const RE_MATH_DEGREE = /\^\{\\circ\}|\^\\circ/g;
const RE_MATH_VEC = /\\vec\{([^{}]*)\}/g;
const RE_MATH_DOT = /\\dot\{([^{}]*)\}/g;
/** An inline span: no `$` inside, no newline (display math is out of
 *  scope, and a multi-line pair is a table or a currency accident). */
const RE_MATH_SPAN = /\$([^$\n]+)\$/g;

/** Translate one span body, or `null` if it must stay literal. The
 *  gate is all-or-nothing, and it runs twice: once on the source, and
 *  again after the rewrites — so a malformed `\frac{F}` (braces absent,
 *  command recognised) fails the second gate instead of half-
 *  translating into `{F}`. */
function mathSpanBody(body: string, weight?: (t: string) => string): string | null {
  for (const m of body.matchAll(RE_MATH_ESCAPE)) {
    if (!MATH_LOOKUP.has(m[0])) return null;
  }
  // ORDER MATTERS, and this is the order it shipped wrong in until 2026-10-30.
  // Glyphs are substituted BEFORE the rewrites, because a rewrite that drops
  // braces can weld a command name to the text it delivered: `\alpha\text{b}`
  // became `\alphab`, a command nobody wrote, and the second gate then threw
  // the whole span away. Substituting first leaves no command name for a
  // rewrite to absorb — `\circ\text{C}` is `°C`, not `\circC`.
  //
  // The terminated pass must still substitute as it goes: dropping the space
  // alone would re-form the command (`\Delta t` → `\Deltat`), which is how
  // this pass first shipped wrong.
  // Mask the groups whose whitespace is the author's, so the strip below
  // cannot touch it: `$65\text{ m}^3$` must keep the value-unit space (ISO
  // 80000-1), and `a \_ b` must keep the spaces around a literal underscore.
  const protectedGroups: string[] = [];
  const masked = body.replace(
    RE_MATH_PROTECT,
    (whole) => `${MATH_MASK}${protectedGroups.push(whole) - 1}${MATH_MASK}`,
  );
  const substituted = masked
    .replace(RE_MATH_DEGREE, "°")
    .replace(RE_MATH_SCRIPT, mathScript)
    .replace(RE_MATH_TERMINATED, (whole: string, cmd: string, space: string) =>
      // A rewrite-only command is consumed by its own braces, never by the
      // terminator rule: `\frac F A` must reach the second gate intact, not
      // lose its command to a space and become `F A`.
      MATH_REWRITE_ONLY.has(cmd)
        ? whole
        : (MATH_LOOKUP.get(cmd) ?? cmd) + (MATH_SPACED.has(cmd) ? space : ""),
    )
    .replace(RE_MATH_TOKEN, (t) =>
      MATH_REWRITE_ONLY.has(t) ? t : (MATH_LOOKUP.get(t) ?? t),
    );
  const out = stripMathSpace(substituted)
    .replace(RE_MATH_MASK, (_m, i: string) => protectedGroups[Number(i)]!)
    // `\text` first: a fraction side is then a word rather than a command, so
    // `\frac{x}{I_{\text{max}}}` is `x/I_max` and not `x/(I_{max})`.
    .replace(RE_MATH_TEXT, "$1")
    .replace(RE_MATH_FRAC, (_m, num: string, den: string) => `${fracSide(num, true)}/${fracSide(den, false)}`)
    .replace(/\\_/g, "_")
    // `\vec` is the one rewrite whose output is *weight* rather than a
    // character: ISO 80000-2's bold, which every face can draw because it is not
    // a codepoint at all. With no weight function supplied the operand is
    // emitted plain — degrade to reading the symbol, never to a broken glyph.
    .replace(RE_MATH_VEC, (_m, operand: string) => (weight ? weight(operand) : operand))
    .replace(RE_MATH_DOT, "$1\u0307")
    .replace(RE_MATH_WORD_SCRIPT, "$1$2");
  // A recognised-but-unconsumed rewrite survives here (`\vec v`, `\frac F A`,
  // an unclosed `\text{oops`), and that is the only way a span can be
  // half-translated. Reject it whole rather than emit half an equation.
  for (const m of out.matchAll(RE_MATH_ESCAPE)) {
    if (!MATH_LOOKUP.has(m[0]) || MATH_REWRITE_ONLY.has(m[0])) return null;
  }
  return out;
}

/** Replace inline math spans with the Unicode they denote
 *  (`$\Delta t$` → `Δt`). A span with no backslash command is left
 *  exactly as authored — which is the currency guard, not a gap: `costs
 *  $5 and $10` pairs into a span with nothing to translate and stays
 *  literal. A span holding an unknown command (`$\oint$`) stays literal
 *  whole — visible degradation, never partial mangling. Fenced code and
 *  code spans route through their own handlers and never reach here. */
export function mathGlyphs(
  s: string,
  mark?: (span: string) => string,
  weight?: (t: string) => string,
): string {
  if (!s.includes("$")) return s; // the common case costs a scan
  return s.replace(RE_MATH_SPAN, (whole, body: string) => {
    // A span with no command is not a decline: it is not evidence of maths at
    // all (the currency guard), so it is never marked. `costs $5 and $10` must
    // not look like a rendering failure.
    if (!RE_HAS_ESCAPE.test(body)) return whole;
    return mathSpanBody(body, weight) ?? (mark ? mark(whole) : whole);
  });
}

// ── The plain repertoire (BRF-SYMBOL-PLAIN) ──────────────────────────

/** Blocks a terminal face has carried since before terminals were a product:
 *  Latin-1 (the silcrow, the degree sign, `×`, `±`, `²`) and General Punctuation
 *  (the em dash, the curly quotes, the bullet). Everything **outside** those two
 *  is the measured variable, and that boundary is the table's derivation, not its
 *  taste: `just fonts` reports 64 emitted codepoints, and the faces it has met
 *  differ only above Latin-1 (`docs/2026-11-04-font-coverage.md`).
 *
 *  So plain mode leaves typography and the address grammar alone — a silcrow
 *  rewritten to `S` would break the thing the page is for — and translates the
 *  repertoire a poor face lacks: the state vocabulary, the maths, the Greek, the
 *  super- and subscripts beyond Latin-1, and the accent forms.
 *
 *  The table is self-checking against the corpus (`tests/symbols-plain.test.ts`):
 *  no dead key, and no repertoire codepoint left unmapped. That is what makes a
 *  hand table admissible here — the specification is the emission, and the table
 *  is the ASCII it chose. */
export const PLAIN_SYMBOLS: ReadonlyArray<readonly [string, string]> = [
  // The state vocabulary — the marks a plan is read by.
  ["\u2713", "[x]"], // ✓ confirmed
  ["\u2717", "[ ]"], // ✗ refused
  ["\u2610", "[ ]"], // ☐ open
  ["\u25C6", "*"], // ◆ the parked/comment mark
  ["\u22EE", ":"], // ⋮ the reserved fold
  ["\u2E2E", "?"], // ⸮ the irony mark
  // Diagram arrows and triangle heads.
  ["\u2192", "->"],
  ["\u27F6", "-->"],
  ["\u25B6", ">"],
  ["\u25B8", ">"],
  ["\u25B2", "^"],
  ["\u25BC", "v"],
  // Maths.
  ["\u2211", "sum"],
  ["\u221D", "prop."],
  ["\u2248", "~="],
  ["\u226B", ">>"],
  ["\u2264", "<="],
  ["\u2265", ">="],
  ["\u2260", "!="],
  ["\u2208", "in"],
  ["\u223C", "~"],
  ["\u221A", "sqrt"],
  // Greek, transliterated — plain mode is a smaller repertoire, not a quieter one.
  ["\u03B1", "a"],
  ["\u03B5", "e"],
  ["\u03BC", "u"],
  ["\u03C1", "r"],
  ["\u03C3", "s"],
  ["\u03C4", "t"],
  ["\u03B8", "th"],
  ["\u03C0", "pi"],
  ["\u03B6", "z"],
  ["\u0394", "D"],
  ["\u03A9", "O"],
  // Scripts beyond Latin-1 (¹ ² ³ ⁰-in-Latin-1 stay: every face has them).
  ["\u2070", "^0"],
  ["\u2074", "^4"],
  ["\u2075", "^5"],
  ["\u2077", "^7"],
  ["\u2082", "_2"],
  ["\u2083", "_3"],
  ["\u2090", "_a"],
  ["\u2093", "_x"],
  ["\u2098", "_m"],
  // The accent forms, flattened (the brief's deferred item, taken because plain
  // mode's promise is a repertoire, not a footnote).
  ["\u1E41", "m'"],
  ["\u0307", "'"],
];

const PLAIN_MAP = new Map(PLAIN_SYMBOLS);
const RE_PLAIN = new RegExp(`[${PLAIN_SYMBOLS.map(([k]) => k).join("")}]`, "gu");

/** The repertoire in ASCII. Pure. Applied to the segments of a line *outside*
 *  code spans — a fenced block or a codespan is literal, and a mode that rewrote
 *  it would be editing the author. */
export function plainSymbols(text: string): string {
  return text.replace(RE_PLAIN, (c) => PLAIN_MAP.get(c) ?? c);
}

// ── The source pass: math outside code ───────────────────────────────

/** A fence marker at the left margin (``` or ~~~, up to three spaces of
 *  indent — CommonMark's own allowance). */
const RE_FENCE_OPEN = /^\s{0,3}(`{3,}|~{3,})/;

/** Is this line the closing marker of `fence`? Same character, at least
 *  as long, nothing else on the line. */
function closesFence(line: string, fence: string): boolean {
  const m = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line);
  return m !== null && m[1]![0] === fence[0] && m[1]!.length >= fence.length;
}

/** Rewrite the segments of a line outside code spans. The backtick split is
 *  structural: the parser will not say which `text` events are code. */
function rewriteOutsideCodeSpans(
  line: string,
  rewrite: (segment: string) => string,
): string {
  let out = "";
  let last = 0;
  for (const m of line.matchAll(/`+[^`]*`+/g)) {
    const at = m.index ?? 0;
    out += rewrite(line.slice(last, at)) + m[0];
    last = at + m[0].length;
  }
  return out + rewrite(line.slice(last));
}

/** Map over every inline math span in a source, outside fenced blocks and
 *  code spans. `fn` returns the replacement, or `null` to leave the span
 *  exactly as authored.
 *
 *  This is the **segmenter**, once, and the policies over it are callers: the
 *  terminal asks the glyph table (`applyMathGlyphs`), the cahier asks pandoc
 *  for MathML (`scripts/html-package.ts`). Two policies over one classifier —
 *  the same rule `chroma` follows for colour, and the reason this is exported
 *  rather than copied: a second span splitter would be a second set of rules
 *  for what counts as code.
 *
 *  `fn` sees **every** span, including command-free ones. The currency guard
 *  (`costs $5 and $10`) is a policy, not a segmentation rule, so it lives in
 *  the caller that needs it. */
export function mapMathSpans(
  source: string,
  fn: (whole: string, body: string) => string | null,
  plain?: boolean,
): string {
  const rewrite = (segment: string): string => {
    const out = segment.replace(RE_MATH_SPAN, (whole, body: string) => fn(whole, body) ?? whole);
    return plain ? plainSymbols(out) : out;
  };
  const lines = source.split("\n");
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (fence === null) {
      const open = RE_FENCE_OPEN.exec(line);
      if (open) {
        fence = open[1]!;
        continue;
      }
      lines[i] = rewriteOutsideCodeSpans(line, rewrite);
    } else if (closesFence(line, fence)) {
      fence = null;
    }
  }
  return lines.join("\n");
}

/** The math pass over a whole source: the glyph table's policy over
 *  `mapMathSpans`. A span with every command in the table is transliterated;
 *  a span with no command at all is not evidence of maths and stays as
 *  authored (the currency guard); anything else is shown whole, and marked
 *  when a `mark` is supplied. */
export function applyMathGlyphs(
  source: string,
  mark?: (span: string) => string,
  weight?: (t: string) => string,
  plain?: boolean,
): string {
  // A page with no `$` still needs the plain pass: the state vocabulary lives in
  // tables and plans, not in maths.
  if (!source.includes("$") && !plain) return source;
  return mapMathSpans(
    source,
    (whole, body) => {
      if (!RE_HAS_ESCAPE.test(body)) return null; // the currency guard
      return mathSpanBody(body, weight) ?? (mark ? mark(whole) : null);
    },
    plain,
  );
}

/** Described diagram block — prose from diagram-describe, rendered as a
 *  muted panel with a left border. The title (if present) sits above the
 *  prose in the diagram-text colour. (BRF-DIAGRAM-DESCRIBE.) */
function describedBlock(
  prose: string,
  ctx: Ctx,
  title?: string | null,
): string {
  const { styler, width } = ctx;
  const indent = "  ";
  const pipe = styler.quotePipe();
  const wrapped = wrapANSI(prose, { width: width - 2, indent, firstIndent: "" });
  const lines = wrapped.map((l) => `${pipe}${bodyInk(l, ctx)}`);
  let out = lines.join("\n");
  if (title) {
    // Title in the diagram-text role, indented to match the left border.
    const titleLine = styler.role("diagram-text", title);
    out = `${indent}${titleLine}\n${out}`;
  }
  return out + "\n\n";
}

/** Mermaid ASCII block: classified, coloured, never wrapped. Beneath
 *  the art, one muted indicator line names the source's home — the
 *  source itself is not rendered (it is tautological in a single-render
 *  seam; `mermaid-to-md --verify` is the drift check, and it reads the
 *  .md, not the render). The `⋮` glyph borrows the state-parked lexicon
 *  ("elided into a further question"). (brief: mermaid-source-omitted.) */
function diagramBlock(art: string, ctx: Ctx, title?: string | null): string {
  const open = tagRawOpen("diagram");
  // Art elides at the code-fence right edge (ADR-UNIVERSAL-ELISION-050):
  // budget + the finalize margin 2 = `width - 2`, where prose stops. The
  // arithmetic here used to be `ctx.width + 2`, which resolves to exactly the
  // terminal width — the last column then holds the glyph the cut lands on, and
  // the terminal soft-wraps it onto the next line. The comment stated that
  // result as the intent; it is the defect. The "art is art" gutter exemption
  // repeals — a wrapped diagram is a diagram pretending to be a taller diagram,
  // and the terminal never soft-wraps what okuda emits. classifyDiagramLine
  // FIRST (border / arrow detection needs the glyphs intact), then the composed
  // line elides — elideToWidth walks ANSI runs and closes open SGR at the cut.
  // Under NO_COLOR the art is the binary's bytes until over budget — parity
  // holds where it always did, the cut is new honesty. (Dogfood find,
  // 2026-10-07: diagram art and elided fences were the two witnesses, because
  // they are the lines that reach the content width.)
  const budget = ctx.width;
  let elided = 0;
  const lines = art.split("\n").map((l) => {
    // A row of padding is a blank row. The engine emits `""` for those today,
    // but a canvas that pads would emit spaces, and eliding a line whose whole
    // content was padding would put a `…` on the glass reporting a loss that
    // did not happen — the one thing a receipt must never do.
    if (l.trim() === "") return "";
    const painted =
      ctx.color === "none"
        ? l
        : classifyDiagramLine(l, ctx.palette, ctx.color) + "\x1b[0m";
    if (displayWidth(painted) <= budget) return painted;
    elided++;
    return elideCanvasRow(painted, budget);
  });
  // Indicator line: the diagram's caption. A leading `title: <caption>`
  // in the mermaid fence (extracted pre-pipe by interceptMermaid) lands
  // here — the `⋮` leads (state-parked colour, vocabulary parity), the
  // caption follows in the muted register. Every fence states the elision
  // (BRF-PROJECTION-LOSSES): the notice used to ride only the untitled
  // branch, so 22 of the silo's 58 fences never said the source is not
  // shown. The titled branch appends the SHORTER clause; the
  // hand-measured arithmetic (longest title + `· source elided` = 79
  // against a 78-column budget) is now guarded rather than load-bearing
  // — the indicator itself elides to the same budget, RAW-protected from
  // wrapping, cut by the same primitive as the art. A cut in the art is
  // a second loss and gets said: `· art elided` rides the same muted
  // clause. The glyph keeps its weight under NO_COLOR (roleBold emits
  // SGR 1 — colour drops, attributes survive); the `⋮` reads as a
  // control among the art.
  const glyph = ctx.styler.roleBold("state-parked", "⋮");
  // The loss note carries the *requirement*, because under the width policy
  // (BRF-DIAGRAM-WIDTH-HANDOFF amendment) a cut is the normal case rather
  // than a failure: the diagram was drawn at its natural width and the glass
  // fell short. `needs N cols` is what widening buys, it is measured from the
  // art itself (no probe, no estimate), and it makes the operator's rule —
  // "if the terminal is too narrow then make it wider" — actionable rather
  // than a slogan. `cols` not `columns`: the note is elided to the budget,
  // and the long word cost a 36-column pane the number it was reporting.
  const note = elided > 0 ? ` · art elided · needs ${artWidth(art)} cols` : "";
  // The engine's source box no longer reaches here: a fence it would not draw
  // is rendered as a code listing by `diagramListingBlock`, with its own
  // reason above it. This block is art, so the standing clause is true.
  const core = title ? "source elided" : "mermaid source elided";
  const base = title ? " " + title + " · " + core : " " + core;
  const fits = (s: string) => displayWidth(glyph + ctx.styler.role("muted", s)) <= budget;
  // Fit ladder: the receipt's claims outrank the caption — the title is
  // first to go, then the standing source clause; the art loss is the
  // NEW fact and holds to the last rung. At comfortable widths every
  // rung fits and the branch bytes are unchanged (the 36-fence
  // byte-stability claim holds where it always applied).
  //
  // The last rung drops the note's leading separator with its clause: `⋮ · art
  // elided` is a `·` with nothing on its left, and an unexplained mark is the
  // thing *attributable structure* fails on. The separator belongs to the
  // clause it joined, not to the note.
  let text = base + note;
  if (!fits(text) && title) text = " " + core + note;
  if (!fits(text) && note) text = note.replace(/^ · /, " ");
  const stmt = ctx.styler.role("muted", text);
  const indOpen = tagRawOpen("diagramsrc");
  const indicator = elideToWidth(`${glyph}${stmt}`, budget);
  return `${open}${lines.join("\n")}${TAG_RAW_CLOSE}\n${indOpen}${indicator}${TAG_RAW_CLOSE}\n\n`;
}

/** A fence the engine will not draw: the **source**, styled as the code
 *  listing it is, with the reason stated above it.
 *
 *  Two presentations became one. The engine hands back a bordered box of the
 *  source (`fallback`, `mermaid-to-md/src/mermaid.rs:3526`) and okuda used to
 *  pass that through — a third presentation nobody asked for, carrying a
 *  foreign frame into okuda's byte stream: its title came from the source's
 *  first word (so a fence led by an `%%{init:…}%%` directive was titled
 *  `%%{init:`), and it re-flowed its own content whenever its canvas was
 *  narrower than the source, which is the wrap this renderer does not do.
 *
 *  okuda already holds the source — it is what it piped in — so the box is
 *  discarded and the fence is rendered the way every other preformatted
 *  listing is: `codeBlockLines`-style, two-space indent, elided at the glass
 *  with `…` (`ADR-PANE-NOT-CANVAS-069`). One presentation for art, one for a
 *  listing, one receipt for a pipe failure: three outcomes and no fourth.
 *
 *  The reason sits ABOVE the listing rather than below, unlike every other
 *  receipt here: a reader arriving at a block needs to know what they are
 *  about to read — source, not a diagram that failed — and a footnote after
 *  twenty lines of mermaid answers a question they have already asked and
 *  answered for themselves. */
function diagramListingBlock(
  source: string,
  why: string,
  ctx: Ctx,
  title?: string | null,
): string {
  const { styler, width } = ctx;
  const glyph = styler.roleBold("state-parked", "\u22ee");
  const caption = title ? ` ${title} ·` : "";
  const note = `${caption} source shown · ${why}`;
  const open = tagRawOpen("diagramsrc");
  const line = elideToWidth(`${glyph}${styler.role("muted", note)}`, ctx.width);
  const listing = source
    .replace(/\n$/, "")
    .split("\n")
    .map((l) =>
      l.trim() === "" ? "" : styler.codeLine("  " + elideToWidth(paintCodeVectors(l, styler), width - 2)));
  const codeOpen = tagRawOpen("code");
  return `${open}${line}${TAG_RAW_CLOSE}\n${codeOpen}${listing.join("\n")}${TAG_RAW_CLOSE}\n\n`;
}

/** No art, and the reason — one muted line where the art would have been.
 *  The counterpart of `diagramBlock`'s `⋮ source elided` receipt, and the
 *  same discipline: a projection loss is *said* (BRF-PROJECTION-LOSSES).
 *  The glyph is `▸`, not `⋮` — `⋮` means "elided into a further question",
 *  and this is not elision: the diagram was asked for and not drawn. Two
 *  statements share the shape — `diagram unavailable · <reason>` when the
 *  pipe failed, and `too wide · needs N columns · M here` when the engine's
 *  layout would not fit the canvas it was given (BRF-DIAGRAM-WIDTH-HANDOFF).
 *  The second is the one that makes the class legible: the requirement is a
 *  constant and the budget is the variable, so a reader can see that the
 *  fix is a wider pane or a smaller diagram, not a retry.
 *  RAW-wrapped so the notice can never be re-wrapped by a later pass, and
 *  elided to the same budget as the art it stands in for. Under NO_COLOR the
 *  attributes survive, as they do for every other receipt. */
function diagramReceipt(
  statement: string,
  ctx: Ctx,
  title?: string | null,
): string {
  const glyph = ctx.styler.roleBold("state-parked", "▸");
  const caption = title ? ` ${title} ·` : "";
  const base = `${caption} ${statement}`;
  const open = tagRawOpen("diagram");
  const indOpen = tagRawOpen("diagramsrc");
  const line = elideToWidth(`${glyph}${ctx.styler.role("muted", base)}`, ctx.width);
  return `${open}${indOpen}${line}${TAG_RAW_CLOSE}${TAG_RAW_CLOSE}\n\n`;
}

/** Blockquote: single-level pipe prefix, muted, re-wrapped at width-2. */
function quoteBlock(children: string, ctx: Ctx): string {
  const { styler, width } = ctx;
  // Strip any inner quote pipes (single-level normalisation); the pipe
  // may carry ANSI colour, so allow optional SGR around it.
  const inner = children
    .replace(/^(?:\x1b\[[0-9;]*m)?│(?:\x1b\[[0-9;]*m)? ?/gm, "")
    .replace(/\n+$/, "");
  const segments = splitRaw(inner);
  const out: string[] = [];
  for (const seg of segments) {
    if (seg.raw !== null) {
      for (const line of seg.raw.split("\n")) {
        out.push(line === "" ? "" : styler.quotePipe() + " " + line);
      }
      continue;
    }
    // An aside is italic — that is the invariant. The pipe is the
    // blockquote cue; the italic is the aside's identity. Inline
    // emphasis inside an aside composes: bold renders bold-italic
    // (visible), italic renders italic (same as the aside — redundant,
    // but correct). The catch: inline spans emit full RESET (styler
    // reset) that kills the outer italic. The fix: wrap the line in
    // italic and re-open italic after every reset in the content. We
    // own the render; the styler gives mode-aware reset (empty in
    // NO_COLOR) so parity holds.
    const reset = styler.reset();
    const italicOpen = styler.roleItalic("emphasis", "").replace(/\x1b\[0m$/, "");
    const lines = wrapANSI(seg.text, { width: width - 2 });
    for (const line of lines) {
      if (line === "") { out.push(""); continue; }
      // Re-open italic after every reset so inline spans compose instead
      // of spilling; close with a single reset at the end.
      const reItalicised = reset ? line.replace(/\x1b\[0m/g, `${reset}${italicOpen}`) : line;
      out.push(styler.quotePipe() + " " + italicOpen + reItalicised + reset);
    }
  }
  return out.join("\n") + "\n\n";
}

interface Segment { text: string; raw: string | null }

/** Split a handler-children string on RAW tags (never-wrapped blocks). */
function splitRaw(s: string): Segment[] {
  const segs: Segment[] = [];
  const re = /\u0000RAW:[a-z]+\u0000([\s\S]*?)\u0000\/RAW\u0000/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) segs.push({ text: s.slice(last, m.index), raw: null });
    segs.push({ text: "", raw: m[1]! });
    last = re.lastIndex;
  }
  if (last < s.length) segs.push({ text: s.slice(last), raw: null });
  return segs;
}

/**
 * List rendering: markers, loose spacing, continuation indents.
 *
 * Every list renders its markers at column 0 (the level-0 assumption) and
 * tags its output NL:<maxInternal> so the parent can (a) detect embedded
 * lists and (b) shift or flatten them. The parent shifts a level-0 block
 * +2 (giving the child col-2 markers / col-4 continuation — contract
 * table) and flattens an already-shifted (level-1) block to continuation
 * text, enforcing the grammar's two-level cap. Top-level tags are
 * stripped at finalize (decisions/005).
 */
function renderList(
  children: string,
  meta: { ordered: boolean; start?: number },
  ctx: Ctx,
): string {
  const { width } = ctx;
  // Nesting depth from the probe pass (0 = top-level), drawn in the
  // same call order the probe recorded it.
  const depth = ctx.listDepths?.[ctx.listSeq++] ?? 0;
  const embedded = [...children.matchAll(/\u0000NL:(\d)\u0000/g)].map((m) =>
    Number(m[1]),
  );
  const maxEmbedded = embedded.length > 0 ? Math.max(...embedded) : -1;
  // maxInternal of this list's own block (for the tag we emit).
  const myTag = Math.min(maxEmbedded + 1, 1);

  const items = children.split(TAG_ITEM).slice(1);
  const itemBlocks: string[] = [];

  items.forEach((item, i) => {
    const marker = meta.ordered ? `${(meta.start ?? 1) + i}.` : "•";
    const markerPrefix = `${marker} `;
    const textCol = displayWidth(markerPrefix);
    // Composition shifts a nested block +4 per level AFTER wrapping
    // (item continuation +2 and the parent's LIST_INDENT +2 — or the
    // flatten equivalent at the depth cap). Budget it here, at wrap
    // time, so every emitted line lands inside the terminal (ADR-004:
    // okuda owns every \n; nested overflow was the violation).
    // Floor of 1, not 4: a floor of 4 plus the marker and the list indent is a
    // composed line that exceeds a small glass, and an over-wide composed line is
    // the terminal soft-wrapping us (same class as the content floor above).
    // Measured: `Math.max(4, ...)` overflowed a 10-12 column glass on every
    // indented line; at 1 the composed line lands exactly on the budget.
    const avail = Math.max(1, width - 4 * depth - textCol - LIST_INDENT);
    const contIndent = " ".repeat(textCol);

    const parts = splitNested(item);
    const lines: string[] = [];
    let firstLine = true;
    for (const part of parts) {
      if (part.nested !== null) {
        const block = part.level >= 1
          // Beyond cap: continuation text. The flatten drops the leading ink with
          // the marker and indent it preceded, so the caller re-inks the line —
          // otherwise the flattened tail of a deeply nested item is the one
          // bright run left in a dimmed paragraph.
          ? flattenNested(part.nested).split("\n")
            .map((l) => (l === "" ? "" : bodyInk(l, ctx))).join("\n")
          : part.nested.split("\n").map((l) => (l === "" ? "" : "  " + l)).join("\n");
        // Loose fit at the parent→first-child seam. Every other pair of
        // blocks in a list gets the blank line from `itemBlocks.join("\n\n")`;
        // the nested block was the exception, so the first child butted
        // against its parent while its siblings were spaced — an
        // inconsistency source blank lines cannot fix, because the list
        // parser normalises them away before the renderer sees them.
        // Only when the item has text of its own: a sub-list that *starts*
        // an item needs no lead.
        if (lines.length > 0) lines.push("");
        lines.push(...block.split("\n"));
        firstLine = false;
        continue;
      }
      const text = part.text.replace(/^\n+/, "").replace(/\n+$/, "");
      if (text === "") continue;
      const wrapped = wrapANSI(text, { width: avail });
      for (const line of wrapped) {
        if (firstLine) {
          // State-glyph lead: colour + bold the leading state glyph on
          // the first line of a list item (brief: state-glyph-render-path).
          // The glyph is content the author chose; the colour honours
          // the lexicon. `◆` is NOT a state role — it stays on the
          // heading/strong channel (priority, not lifecycle).
          lines.push(bodyInk(markerPrefix + styleStateGlyph(line, ctx.styler), ctx));
          firstLine = false;
        } else {
          lines.push(bodyInk(contIndent + line, ctx));
        }
      }
    }
    if (lines.length === 0) lines.push(bodyInk(markerPrefix.trimEnd(), ctx));
    itemBlocks.push(lines.join("\n"));
  });

  const body = itemBlocks.join("\n\n") + "\n\n";
  // Indent the whole list block by LIST_INDENT so list markers sit
  // to the right of body paragraphs (Glow list level_indent).
  const indented = body
    .split("\n")
    .map((l) => (l === "" ? "" : " ".repeat(LIST_INDENT) + l))
    .join("\n");
  return tagNestedOpen(myTag) + indented + TAG_NESTED_CLOSE;
}

/** Strip list markers and indent as continuation text (cap flatten). The
 *  line's own wrap-indent is removed too (trimStart): a marker line and its
 *  continuation must share one base column, or the flattened item tears —
 *  the first line at the parent's indent, the tail eight columns deeper.
 *
 *  The leading run may be escapes as well as spaces: a nested list's leaves
 *  carry body ink, and the ink sits before the indent, so a marker strip that
 *  saw only whitespace would leave `•` welded to the flattened line. Strip the
 *  leading escapes and the marker together; the escapes go with the indent they
 *  preceded, and inner runs (a bold lead, a glyph) are untouched. */
function flattenNested(body: string): string {
  return body
    .split("\n")
    .map((l) => {
      const stripped = l.replace(/^(?:\x1b\[[0-9;]*m|\s)*(?:•|\d+\.)\s+/, "").trimStart();
      return stripped === "" ? "" : "  " + stripped;
    })
    .join("\n");
}

interface ListPart { text: string; nested: string | null; level: number }

/** Split list-item children into text segments and nested-list blocks. */
function splitNested(item: string): ListPart[] {
  const parts: ListPart[] = [];
  const re = /\u0000NL:(\d)\u0000([\s\S]*?)\u0000\/NL\u0000/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(item)) !== null) {
    if (m.index > last) parts.push({ text: item.slice(last, m.index), nested: null, level: 0 });
    parts.push({
      text: "",
      nested: m[2]!.replace(/^\n+|\n+$/g, ""),
      level: Number(m[1]),
    });
    last = re.lastIndex;
  }
  if (last < item.length) parts.push({ text: item.slice(last), nested: null, level: 0 });
  return parts;
}

/** Table uniform presentation layer (brief: table-rendering-policy). */
/** A table's column geometry: the widths the renderer WILL draw, computed
 *  here and nowhere else. It is exported (BRF-TABLE-SLOT-INSTRUMENT) because
 *  the layout is not observable from the rendered output — a lint, a test or
 *  a debug path must ask the allocator, not infer its answer from the bytes.
 *  Pure: text in, widths out, no styling and no rendering. */
export interface TableLayout {
  cols: number;
  /** The fit width: the glass capped at the band. */
  target: number;
  /** natural > target && wordBudget <= target — the wrapped row block. */
  wrap: boolean;
  /** The author's natural width, sum of colWidth + gutters. */
  natural: number;
  /** colWidth's sum-less-floors + gutters; the wrap's predicate. */
  wordBudget: number;
  /** Per column: the longest body cell (the author's need). */
  bodyNat: number[];
  /** Per column: the longest unbreakable body segment. */
  bodyWord: number[];
  /** Per column: the header's longest word — a label may be tall, not wide. */
  headWord: number[];
  /** Per column: max(bodyNat, headWord) — the drawn width when not wrapped. */
  colWidth: number[];
  /** Per column: the longest unbreakable segment, header or body. */
  wordFloor: number[];
  /** Per column: the width actually drawn — colWidth, or floor + even slack. */
  slots: number[];
}

/** The measurement and allocation behind every generic table. A column's width
 *  is what its BODY needs, with the header contributing only its longest WORD
 *  (a label may be three lines tall, so it must not hold columns open for three
 *  characters of data). The wrap allocates each column its floor and splits the
 *  slack EVENLY — no per-column need, no proportional budget (ADR-055). */
export function tableSlots(
  header: readonly (string | null | undefined)[],
  rows: readonly (readonly (string | null | undefined)[])[],
  width: number,
): TableLayout {
  const cols = Math.max(header.length, ...rows.map((r) => r.length));
  const bodyNat = new Array<number>(cols).fill(0);
  const bodyWord = new Array<number>(cols).fill(0);
  const headWord = new Array<number>(cols).fill(0);
  // A word's floor is its longest UNBREAKABLE SEGMENT, not its longest
  // whitespace token (BRF-TABLE-GLASS-FIT). A URL or path carries the
  // delimiters a reader already parses as separators, so it may wrap after one.
  const longestWord = (text: string, into: number[], i: number): void => {
    for (const word of stripANSI(text).split(/\s+/)) {
      for (const seg of word.split(RE_BREAK_AFTER)) {
        into[i] = Math.max(into[i]!, displayWidth(seg));
      }
    }
  };
  header.forEach((text, i) => longestWord(text ?? "", headWord, i));
  for (const r of rows) {
    r.forEach((text, i) => {
      const t = text ?? "";
      bodyNat[i] = Math.max(bodyNat[i]!, displayWidth(t));
      longestWord(t, bodyWord, i);
    });
  }
  const colWidth = bodyNat.map((n, i) => Math.max(n, headWord[i]!));

  const gutter = 3;
  // The FIT WIDTH: the glass, capped at the band (BRF-TABLE-LADDER). Both the
  // composition and the cut use THIS width, so the two can no longer disagree.
  const target = Math.min(width, BAND_CONTENT);

  // A column's floor is its longest unbreakable segment, header or body. No
  // share may fall below it without eliding content; the floor is the
  // PREDICATE's unit, never an allocation across columns.
  const wordFloor = colWidth.map((_, i) => Math.max(headWord[i]!, bodyWord[i]!));

  // Two states and a total order (BRF-TABLE-GLASS-FIT). WIDE-ENOUGH: every
  // column's floor fits the target, so the columns WRAP to the target and
  // nothing is hidden. TOO-NARROW: a floor does not fit, so the table draws at
  // the author's widths and the composed line is cut at the target.
  const natural = colWidth.reduce((a, w) => a + w, 0) + gutter * (cols - 1);
  const wordBudget = wordFloor.reduce((a, w) => a + w, 0) + gutter * (cols - 1);
  const wrap = natural > target && wordBudget <= target;

  // The wrap's allocation, and why it is not the ladder: every column takes its
  // floor and the SLACK IS SPLIT EVENLY — no per-column need, no completion
  // order, no proportional budget. The floor test above is a predicate at the
  // fit width, never an allocator across columns.
  let slots = colWidth;
  if (wrap) {
    const avail = target - gutter * (cols - 1);
    const slack = avail - wordFloor.reduce((a, w) => a + w, 0);
    const base = Math.floor(slack / cols);
    const rem = slack % cols;
    slots = wordFloor.map((w, i) => w + base + (i < rem ? 1 : 0));
  }
  return { cols, target, wrap, natural, wordBudget, bodyNat, bodyWord, headWord, colWidth, wordFloor, slots };
}

function renderTable(t: TableState, ctx: Ctx): string {
  const { styler, width } = ctx;
  const header = t.headerRows[0] ?? [];
  const rows = t.bodyRows;
  if (header.length === 0 && rows.length === 0) return "";

  const cols = Math.max(
    header.length,
    ...rows.map((r) => r.length),
  );

  // Patterned surface? A 3-column table whose last column carries jump
  // wiring is the menu pattern (slug → callsign → number, ADR-022): the
  // renderer owns the closed vocabulary — right-anchored roles, priority
  // suppression. Any other shape, wired or not, is a generic table.
  // (td-b81597 — the table consumer of the elision primitive, reframed.)
  if (cols === 3 && rows.some((r) => r[2]?.wired)) {
    return renderMenuTable(t, ctx);
  }

  // The column geometry — computed by the pure instrument, the only place the
  // slots exist. The layout is not observable from the rendered output
  // (BRF-TABLE-SLOT-INSTRUMENT), so the renderer and every checker ask the
  // same function rather than inferring an answer from the bytes.
  const { target, wrap, slots } = tableSlots(
    header.map((c) => c?.text ?? ""),
    rows.map((r) => r.map((c) => c?.text ?? "")),
    width,
  );

  const gutter = 3;

  // The EDGE CUT (ADR-TABLE-EDGE-CUT-055). The table renders at the author's widths
  // and is never squeezed: when the glass is narrower than the table, the composed
  // LINE is elided at the content budget with `…` at the cut — the same policy a
  // diagram line gets, so the visible prefix stays a proper table with aligned
  // columns and the tail falls off one edge. This replaced the ladder, which asked
  // "how do I make this fit" of an artefact that was written down and cannot be
  // elided; the ladder's own measurements are the evidence for its removal.
  const cut = (line: string): string =>
    displayWidth(line) > target ? elideToWidth(line, target) : line;

  const sep = ` ${styler.tablePipe()} `;
  const bodySep = " ".repeat(gutter);
  const headDrawn: string[] = [];
  const bodyDrawn: string[][] = [];
  let headHeight = 0;
  if (header.length > 0) {
    // Headers wrap and never elide (BRF-TABLE-LADDER). A header is one block, so
    // its cost is O(1) table lines where a body cell's is O(rows) — and the label
    // is the column's decode key, so it is the last thing that should be cut.
    const headLines: string[][] = Array.from({ length: cols }, (_, i) => {
      const c = header[i];
      if (!c) return [" ".repeat(slots[i]!)];
      const slot = slots[i]!;
      const text = styler.roleBold("table-header", c.text);
      const wrapped = slot > 0 && displayWidth(c.text) > slot
        ? wrapANSI(text, { width: slot })
        : [text];
      // The slot is at least the column's longest word, so a wrapped line always
      // fits it: a header pads, never cuts.
      return wrapped.map((l) => padNatural({ text: l, align: c.align }, i, slots));
    });
    headHeight = Math.max(1, ...headLines.map((l) => l.length));
    for (let k = 0; k < headHeight; k++) {
      // Every line of the header block carries the column separators, so the grid
      // survives a label three lines tall — and the composed line is then cut at
      // the glass like every other line in the table.
      headDrawn.push(
        cut(headLines.map((l, i) => l[k] ?? " ".repeat(slots[i]!)).join(sep).replace(/[ ]+$/, "")),
      );
    }
  }
  for (const r of rows) {
    // Compose each cell to lines, then let the tallest cell set the row block's
    // height: the shorter cells pad with air so the grid survives the wrap. Below
    // the cap every cell is one line, and the block is one line deep — the shape
    // the edge cut always drew.
    const cellLines: string[][] = [];
    for (let i = 0; i < cols; i++) {
      const raw = r[i]?.text ?? "";
      // State-glyph column: colour + bold a leading state glyph via the
      // lexicon role. Applied to non-key columns (i>0); the key column
      // already gets table-key styling. The first column's glyph, if any,
      // rides in table-key bold — a separate axis, not state. (brief:
      // state-glyph-render-path.)
      const styled = i === 0 ? raw : styleStateGlyph(raw, styler);
      const cell: Cell = i === 0
        ? { text: styler.roleBold("table-key", r[0]?.text ?? ""), align: r[0]?.align }
        : { text: bodyInk(styled, ctx), align: r[i]?.align };
      const slot = slots[i]!;
      const lines = wrap && slot > 0 && displayWidth(cell.text) > slot
        ? wrapANSI(cell.text, { width: slot })
        : [cell.text];
      cellLines.push(lines.map((l) => padNatural({ text: l, align: cell.align }, i, slots)));
    }
    const height = Math.max(1, ...cellLines.map((l) => l.length));
    const block: string[] = [];
    for (let k = 0; k < height; k++) {
      // The row is composed at its slots and cut at the glass — never squeezed,
      // so the cells that fit are whole. Trailing pad is trimmed FIRST: a cut
      // that lands in a row's own padding would put a `…` on the glass claiming
      // a loss that did not happen.
      block.push(
        cut(cellLines.map((l, i) => l[k] ?? " ".repeat(slots[i]!)).join(bodySep).replace(/[ ]+$/, "")),
      );
    }
    bodyDrawn.push(block);
  }

  // Trailing pad spaces are ours, not content — trim per line BEFORE measuring,
  // so the rule brackets what is actually drawn and not what was padded.
  const trim = (l: string): string => l.replace(/[ ]+$/, "");
  const headLines = headDrawn.map(trim);
  const bodyBlocks = bodyDrawn.map((b) => b.map(trim).join("\n"));

  // The rule is the TABLE's width, not the glass's (BRF-TABLE-LADDER): a bracket
  // wider than its contents is a promise the table does not keep, and it was up
  // to 103 columns of air under the bar. Measured off the lines actually
  // emitted, so the bar cannot disagree with the cells it brackets.
  const tableWidth = [...headDrawn, ...bodyDrawn.flat()].reduce(
    (a, l) => Math.max(a, displayWidth(trim(l))),
    0,
  );
  const rule = styler.rule(tableWidth);

  // Header block + its rule (the rule belongs to the header, not the rows); body
  // rows keep a 3-space gutter so columns align with the header separators.
  // Loose rows: a blank line between BLOCKS. A wrapped row is one block — its
  // lines stay contiguous, or the grid dissolves into single-column stripes.
  const headPart = headLines.length > 0 ? headLines.join("\n") + "\n" + rule + "\n\n" : "";
  const bodyPart = bodyBlocks.length > 0 ? bodyBlocks.join("\n\n") + "\n\n" : "";
  return headPart + bodyPart + rule + "\n\n";
}

/** Right-anchored role layout for patterned surfaces (ADR-022, td-b81597):
 *  the menu pattern as a closed vocabulary — number (floor) at the far
 *  right edge, callsign its stable home left of it, slug filling leftward.
 *  Suppression, not wrap: the slug truncates with `…` (the transition
 *  rung), then suppresses entirely when the budget can't hold a scan
 *  unit; the callsign+number floor never reflows — freed space is empty
 *  left. The strong-stop and the stable home are the same thing: the
 *  number is always at the right edge; widening reverses the ladder
 *  (suppressed → truncated → full slug). The compositor emits full
 *  content; the renderer truncates to the live budget (retires
 *  reg-menu's 50-char slug cap — a compositor guessing width it
 *  doesn't have). */
function renderMenuTable(t: TableState, ctx: Ctx): string {
  const { styler, width } = ctx;
  const header = t.headerRows[0] ?? [];
  const rows = t.bodyRows;

  const GUTTER = 3; // matches the generic body gutter
  const csW = Math.max(
    1,
    ...rows.map((r) => displayWidth(r[1]?.text ?? "")),
    displayWidth(header[1]?.text ?? ""),
  );
  const numW = Math.max(
    1,
    ...rows.map((r) => displayWidth(r[2]?.text ?? "")),
    displayWidth(header[2]?.text ?? ""),
  );
  const rightW = csW + GUTTER + numW;
  const slugBudget = width - rightW - GUTTER;
  const floorFits = rightW + GUTTER <= width;

  const out: string[] = [];
  // The degenerate branch mirrors the body's: the floor itself overruns,
  // so the header elides the callsign slot and drops the pipes — the
  // columns are the scan signal, and they still align with the body.
  const csSlot = Math.max(1, width - numW - GUTTER);
  if (header.length > 0) {
    if (floorFits) {
      const sep = ` ${styler.tablePipe()} `;
      const h0 = styler.roleBold("table-header", header[0]?.text ?? "");
      const h1 = styler.roleBold("table-header", header[1]?.text ?? "");
      const h2 = styler.roleBold("table-header", header[2]?.text ?? "");
      const slugPart = slugBudget >= 4
        ? padDisplay(elideToWidth(h0, slugBudget), width - rightW - GUTTER)
        : " ".repeat(width - rightW - GUTTER);
      out.push(slugPart + sep + padDisplay(h1, csW) + sep + padStartDisplay(h2, numW));
    } else {
      const h1 = styler.roleBold("table-header", header[1]?.text ?? "");
      const h2 = styler.roleBold("table-header", header[2]?.text ?? "");
      out.push(
        padDisplay(elideToWidth(h1, csSlot), csSlot) +
          " ".repeat(GUTTER) + padStartDisplay(h2, numW),
      );
    }
    out.push(styler.rule(width));
  }
  for (const r of rows) {
    const num = bodyInk(r[2]?.text ?? "", ctx);
    const cs = bodyInk(r[1]?.text ?? "", ctx);
    let line: string;
    if (!floorFits) {
      // Degenerate: the floor itself overruns — elide the callsign, the
      // number keeps its home (width floor 10 means numW always fits).
      line = padDisplay(elideToWidth(cs, csSlot), csSlot) +
        " ".repeat(GUTTER) + padStartDisplay(num, numW);
    } else {
      const rb = padDisplay(cs, csW) + " ".repeat(GUTTER) +
        padStartDisplay(num, numW);
      const slug = styler.roleBold("table-key", r[0]?.text ?? "");
      const left = slugBudget >= 4
        ? padDisplay(elideToWidth(slug, slugBudget), width - rightW)
        : " ".repeat(width - rightW); // suppressed — freed space is empty left
      line = left + rb;
    }
    out.push(line);
  }
  if (header.length > 0 || rows.length > 0) out.push(styler.rule(width));
  // Trailing pad spaces are ours, not content — trim per line (loose rows
  // keep the blank line between; the header rule belongs to the header).
  const trimmed = out.map((l) => l.replace(/[ ]+$/, ""));
  if (header.length > 0) {
    return trimmed.slice(0, 2).join("\n") + "\n\n" +
      trimmed.slice(2).join("\n\n") + "\n\n";
  }
  return trimmed.join("\n\n") + "\n\n";
}

/** Pad or align a cell to its column width. It never elides: under
 *  ADR-TABLE-EDGE-CUT-055 a table is composed at the author's widths and the
 *  composed LINE is cut at the glass, so a cell is only ever padded. Colour is
 *  applied by the caller; elision is `cut`'s job, at the edge. */
function padNatural(c: Cell, i: number, colWidth: number[]): string {
  const w = colWidth[i]!;
  switch (c.align) {
    case "right":
      return padStartDisplay(c.text, w);
    case "center":
      return padCenterDisplay(c.text, w);
    default:
      return padDisplay(c.text, w);
  }
}

/** Final document assembly: strip tags, apply margins, tidy edges. */
/** Paint the code-comment vector markers (`okuda-codevec`, injected by
 *  `annotateSource` in code mode) in the vector role. A coloured code fence
 *  never reaches the prose handlers — chroma colours it before any handler
 *  runs — so these markers are painted here and in `codeBlockLines` /
 *  the generic code handler, and always BEFORE elision (an unpainted marker
 *  is 19 columns wide and can be cut mid-token). The enclosing SGR is
 *  restored after the badge, or the rest of the line loses its code colour
 *  (the badge's reset is a hard reset). The distinct `codevec` name keeps a
 *  literal `%okuda-vector:NN%` in a code sample or fixture untouched. Pure. */
function paintCodeVectors(text: string, styler: ReturnType<typeof makeStyler>): string {
  if (!text.includes("okuda-codevec")) return text;
  const active = (prefix: string): string => {
    const runs: string[] = [];
    for (const m of prefix.matchAll(/\x1b\[([0-9;]*)m/g)) {
      const p = m[1] ?? "";
      if (p === "" || p === "0") runs.length = 0;
      else runs.push(m[0]!);
    }
    return runs.join("");
  };
  return text.replace(
    /%{1,2}okuda-codevec:(\d{1,2})%{1,2}/g,
    (_m, n: string, offset: number) =>
      styler.roleBold("vector", `\u00a7${n}`) + active(text.slice(0, offset)),
  );
}

function finalize(rendered: string, styler: ReturnType<typeof makeStyler>): string {
  const stripped = paintCodeVectors(stripTags(rendered), styler);
  // 2-char left margin on every non-empty line (Glow Document margin).
  // Right margin is implicit: wrap used (width - 4), so content stops
  // 2 cols short of the terminal edge.
  const margined = stripped
    .split("\n")
    .map((l) => (l === "" ? "" : "  " + l))
    .join("\n");
  // **No leading blank line** (reversed 2026-12-25, was "Glow parity: breathing
  // room above the doc"). Breathing room is a property of a SURFACE, not of a
  // document: a file does not begin with a blank line, and emitting one made the
  // glass pay for the same row twice — chrome margin above, document line below
  // — with the document's copy scrollable and the chrome's not, which is how the
  // top edge read as one blank or two depending on where the reader had scrolled
  // (td-243136's follow-up, seen by the principal as "an edge effect").
  // A surface that clears its own screen and wants the row adds it there:
  // `--watch` does (`src/cli.ts`). The TUI adds its margin as chrome
  // (`TOP_MARGIN`, `src/tui.ts`). One mechanism, one owner.
  return margined.replace(/\n+$/, "") + "\n";
}
