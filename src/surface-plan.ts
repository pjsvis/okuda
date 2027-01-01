/**
 * surface-plan.ts — the figure-ground pair's lifecycle, as bytes.
 *
 * The pair is the glass's (`ADR-GLASS-INK-073`), so a program that calibrates or
 * holds it is a **tenant**: read what the host has, take it, give it back. This
 * module is that tenancy and nothing else — pure, so the *order* is asserted
 * rather than discovered at a terminal.
 *
 * Three rules, each one a bug already paid for:
 *
 *  1. **No read, no tenancy.** A set without a give-back is a leak, and a timeout
 *     means own nothing — `scripts/probe-osc.ts`'s own rule, one level down. Here
 *     it is enforced structurally: the reply is an argument, so a plan cannot be
 *     built for a host that never answered.
 *  2. **Not ours under a multiplexer.** `$TMUX`, `$STY`, Herdr, Zellij and Wezterm
 *     proxy the answer, so the reply that comes back may describe a pane rather
 *     than the glass. Refuse, and inherit. The test is the environment, not the
 *     reply — a multiplexer that answers politely is still not the glass.
 *  3. **Give back what the host said**, the exact string, not a re-serialised hex:
 *     `rgb:1e1e/1e1e/2e2e` and `#1e1e2e` are both in the wild, and only one of
 *     them is what that host will accept as itself.
 *
 * **What this module does not own: the screen.** The alt-screen belongs to the
 * caller; what the caller must respect is that `leave` runs *before* the screen
 * is left. A full-screen program that exits the alt-screen still holding the pair
 * paints one frame of the wrong page — the FOUT class — so the pair's restore is
 * here and the screen's exit is not.
 *
 * **Why `enter` is the set half only.** A function that emits both a question and
 * its own answer cannot fail closed: it would have to write a read before knowing
 * whether it may own. So the read is `QUERY`, a separate export the caller sends
 * first, and `surfacePlan` refuses without its result.
 */

/** The wire vocabulary: CSI, the string terminator, and the bell some hosts
 *  answer with. Exported because the caller writes and reads these bytes too. */
export const ESC = "\x1b";
export const ST = `${ESC}\\`;
const BEL = "\x07";

/** The nine facts the lifecycle is allowed to know about its host. Named reads,
 *  one at a time, so no environment object is ever handed around. */
export interface HostEnv {
  TERM?: string | undefined;
  COLORTERM?: string | undefined;
  TERM_PROGRAM?: string | undefined;
  TMUX?: string | undefined;
  STY?: string | undefined;
  HERDR_ENV?: string | undefined;
  HERDR_PANE_ID?: string | undefined;
  ZELLIJ?: string | undefined;
  WEZTERM_PANE?: string | undefined;
  /** Set by kitty itself when kitty is the emulator in front of us. An
   *  *identity*, not furniture: kitty answers its own OSC queries and does not
   *  proxy them to a host above it, which makes it the evidence that an inherited
   *  multiplexer marker is history rather than geography (measured 2026-12-30). */
  KITTY_WINDOW_ID?: string | undefined;
}

/** What the host answered, byte-for-byte. The strings are kept, not their parse:
 *  the parse is for reading, the string is for giving back. */
export interface SurfaceReply {
  bg: string;
  fg: string;
}

/** A host that can be asked at all, and what it said. `reply` absent means it
 *  never answered — the case the plan must inherit on, not retry. */
export interface Host extends HostEnv {
  tty: boolean;
  reply?: SurfaceReply | null;
}

export type Command = "own" | "inherit";

export interface SurfacePlan {
  command: Command;
  /** The set bytes, in order: foreground, then background. Empty when inherit. */
  enter: string[];
  /** The give-back bytes, in order: foreground, then background. Empty when inherit. */
  leave: string[];
}

/** The read half. Background first, matching the probe's own order. */
export const QUERY = {
  bg: `${ESC}]11;?${ST}`,
  fg: `${ESC}]10;?${ST}`,
} as const;

/** One default-colour assignment. Only `OSC 10` and `OSC 11` — the palette
 *  (`OSC 4`), the cursor (`OSC 12`) and the reset-to-initial pair (`OSC 110`,
 *  `OSC 111`) are deliberately absent: the pair in play is exactly what the
 *  gates measure. */
export function setOsc(code: 10 | 11, value: string): string {
  return `${ESC}]${code};${value}${ST}`;
}

/** The host facts, named one at a time. Not a single object read and handed
 *  around: a wholesale environment read is how values that were never wanted end
 *  up in a transcript, and nothing here needs more than these nine. */
export function hostFacts(): HostEnv {
  return {
    TERM: process.env.TERM,
    COLORTERM: process.env.COLORTERM,
    TERM_PROGRAM: process.env.TERM_PROGRAM,
    TMUX: process.env.TMUX,
    STY: process.env.STY,
    HERDR_ENV: process.env.HERDR_ENV,
    HERDR_PANE_ID: process.env.HERDR_PANE_ID,
    ZELLIJ: process.env.ZELLIJ,
    WEZTERM_PANE: process.env.WEZTERM_PANE,
    KITTY_WINDOW_ID: process.env.KITTY_WINDOW_ID,
  };
}

/** The hosts whose answers cannot be trusted to describe the outermost glass.
 *
 *  **A marker is evidence only while it is geography, and environment variables
 *  are inherited furniture.** Measured 2026-12-30: a kitty window launched from a
 *  Herdr pane's shell reports `TERM=xterm-kitty` with `TERM_PROGRAM=herdr` and
 *  `HERDR_ENV` set, answers `OSC 11;?` in 1 ms and honours the set byte-exactly —
 *  and this function refused to own it, so Gloam ran in kitty with the host's
 *  ground. The reply was the glass; the marker described a shell three processes
 *  away.
 *
 *  So the order matters, and it is not a list of favourites:
 *
 *   1. **A multiplexer that intercepts OSC always counts** — `tmux`, `screen`,
 *      `zellij` sit above the emulator and answer in its stead, whatever is set
 *      below them (`KITTY_WINDOW_ID` under `$TMUX` is still a proxied reply).
 *   2. **An emulator that answers for itself settles it** — `KITTY_WINDOW_ID` is
 *      set by kitty about kitty, and kitty does not forward the query upward.
 *   3. **Otherwise the pane markers describe a compositor above us** — Herdr over
 *      Ghostty is the case this list was written for, and it still refuses. */
export function multiplexer(host: HostEnv): string | null {
  if (host.TMUX) return "tmux";
  if (host.STY) return "screen";
  if (host.ZELLIJ) return "zellij";
  if (host.KITTY_WINDOW_ID) return null; // kitty answered for itself: the reply is the glass
  if (host.HERDR_ENV || host.HERDR_PANE_ID) return "herdr";
  if (host.WEZTERM_PANE) return "wezterm";
  return null;
}

/** **Mode 1007 (alternate scroll) is a courtesy, not a contract.** It turns wheel
 *  events into arrow keys while the alt screen is up — nice, not load-bearing —
 *  and a host that does not know it logs a parse error on every write (kitty:
 *  `Unsupported screen mode: 1007 (private)`, measured 2026-12-30, once per
 *  alternate-screen transition). So it is written only where it is a mode of the
 *  family that implements it, and never where the host says otherwise. */
export function altScroll(host: HostEnv, on: boolean): string {
  if (host.KITTY_WINDOW_ID) return ""; // kitty does not implement 1007 and says so in its log
  return on ? "\x1b[?1007h" : "\x1b[?1007l";
}

/** `rgb:R/G/B` with each channel 1–4 hex digits, or `#rrggbb`. Both spellings are
 *  in the wild: xterm-family hosts answer in `rgb:`, several newer ones in hex.
 *
 *  `end` is where the sequence stopped, and it is part of the answer because the
 *  bytes *after* it are somebody else's: on the TUI's launch path the reply and
 *  a keystroke arrive in the same read, and a reader that cannot say where its
 *  sequence ended eats the keystroke (measured 2026-12-30 — the first smoke run
 *  hung on the `q` it had swallowed). */
export function parseOscReply(reply: string, code: number): { hex: string | null; raw: string; end: number } | null {
  // \e]11;rgb:1e1e/1e1e/2e2e\e\\   |   \e]10;#cdd6f4\a
  const re = new RegExp(`\\x1b\\]${code};([^\\x07\\x1b]*)(?:${ESC}\\\\|${BEL})`);
  const m = reply.match(re);
  if (!m) return null;
  const raw = m[1]!;
  const end = (m.index ?? 0) + m[0].length;
  const rgb = raw.match(/^rgb:([0-9a-f]{1,4})\/([0-9a-f]{1,4})\/([0-9a-f]{1,4})$/i);
  if (rgb) {
    const scale = (s: string): string => {
      // X11's `rgb:` syntax: each component is a *fraction of the maximum
      // representable in its width*, not a left-aligned bit pattern. So `f` is
      // 15/15 = 1.0, not 0xf000/0xffff — the difference between #ff0088 and
      // #ef007c for a one-digit reply. Real hosts answer in 2 or 4 digits, but a
      // parse that is only right for the common case is a parse that lies quietly.
      const max = (1 << (4 * s.length)) - 1;
      return Math.round((parseInt(s, 16) / max) * 255).toString(16).padStart(2, "0");
    };
    return { hex: `#${scale(rgb[1]!)}${scale(rgb[2]!)}${scale(rgb[3]!)}`, raw, end };
  }
  const hex = raw.match(/^#[0-9a-f]{6}$/i);
  return hex ? { hex: raw.toLowerCase(), raw, end } : { hex: null, raw, end };
}

/** Why this host must be inherited rather than owned, or null when it may be
 *  owned. Every reason is a refusal in the caller's own words, because a
 *  fail-closed path that says nothing is indistinguishable from a bug. */
export function surfaceRefusal(host: Host): string | null {
  if (!host.tty) return "not a tty — a query from a pipe would be an answer about a pipe";
  const mux = multiplexer(host);
  if (mux) return `${mux} is present and its panes are not ours`;
  if (!host.reply?.bg) return "the background never answered, so there is nothing to give back";
  if (!host.reply?.fg) return "the foreground never answered, so there is nothing to give back";
  return null;
}

/** **The closing receipt** — one line, for the main screen. Null when there is
 *  nothing to say: an inherited glass is today's behaviour, and a receipt for it
 *  would be noise on every launch.
 *
 *  There is no `RESTORE DID NOT MATCH` case, and that is a claim rather than an
 *  omission: `surfacePlan` cannot be built without **both** raw replies
 *  (`surfaceRefusal`), so the give-back is always the host's own string, and a
 *  host that ignores a set has also ignored nothing of ours — it never moved.
 *  A read-back on the exit path would buy a second stall for a case four probe
 *  receipts already excluded, at the moment a reader is waiting for a prompt. */
export function receipt(plan: SurfacePlan, pair: { bg: string; fg: string }): string | null {
  if (plan.command === "inherit") return null;
  return `glass owned ${pair.bg}/${pair.fg} · restored`;
}

/** `own` when the host may be taken and given back, `inherit` otherwise. */
export function surfaceCommand(host: Host): Command {
  return surfaceRefusal(host) === null ? "own" : "inherit";
}

/** The lifecycle for a pair. Inherit returns two empty lists — **no byte at all**,
 *  not even a read: a fail-closed path that emits a read is still a state change.
 *  Own returns the set order (fg, bg) and the give-back order (fg, bg), the latter
 *  in the host's own spelling. */
export function surfacePlan(host: Host, pair: { bg: string; fg: string }): SurfacePlan {
  if (surfaceCommand(host) === "inherit") return { command: "inherit", enter: [], leave: [] };
  return {
    command: "own",
    enter: [setOsc(10, pair.fg), setOsc(11, pair.bg)],
    leave: [setOsc(10, host.reply!.fg), setOsc(11, host.reply!.bg)],
  };
}
