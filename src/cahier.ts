/**
 * cahier.ts — the export seam: the document on the glass, to one HTML file (the
 * `77` actuator).
 *
 * The cahier is not ours to build here: it is a binary (`scripts/html-package.ts`,
 * compiled as `cahier`) with its own `--help`, and this file is only the handover —
 * which binary, and which argument. The ladder is the sibling of the clone's host
 * resolution (`ADR-ENVIRONMENT-ANSWERS-068`): an explicit declaration, then the
 * convention on PATH, then an honest refusal that names both remedies rather than
 * failing silently.
 *
 * **The object is the document on the glass, always.** `77` acts on `currentFile`
 * exactly as `88` edits it and `99` clones it — a dereferenced render included.
 * A verb whose object depended on how the reader arrived would be a mode by
 * another name, and the pair that would qualify it (`backstack`) is one deep by
 * construction: "this document" is a FILE in front of the reader, never a position
 * in a tour. The audience question is answered by the receipt, not by a gate: the
 * flash names the file, and the whole-argument export is `u` then `77`.
 *
 * **The argument is absolute** (`resolve`), for the reason the launch line is: a
 * relative path is a promise about someone else's working directory, and the
 * cahier resolves the document's references relative to it.
 *
 * Reads one env var and the filesystem; pure otherwise.
 */

import { resolve } from "node:path";

/** A resolved handover, or the refusal. The `source` names the rung that
 *  answered, so a failure can say which winner it expected. */
export type CahierSpec =
  | { cmd: string; args: string[]; source: "OKUDA_CAHIER" | "path" }
  | { error: string };

/** Split a declaration into command + arguments: `OKUDA_CAHIER` names anything
 *  (`cahier --max-panels 40`), and the tail is passed through verbatim. */
function declare(declared: string): { cmd: string; args: string[] } {
  const [cmd, ...args] = declared.trim().split(/\s+/);
  return { cmd: cmd ?? "", args };
}

/** The export's argv for one document. One argument: the cahier owns its output
 *  path (`html/`, its own default) and its own flags — a second owner of the
 *  artefact's location is a second thing to keep in step. Pure. */
export function cahierArgs(doc: string, cwd: string = process.cwd()): string[] {
  return [resolve(cwd, doc)];
}

/**
 * Resolve the cahier binary:
 *
 *  1. `OKUDA_CAHIER` — an explicit declaration, which may carry arguments.
 *  2. `cahier` on PATH — the `just install` symlink.
 *  3. an honest refusal naming both remedies.
 *
 * Injected `which` so the ladder is a table in a test, not a machine fact.
 */
export function resolveCahier(
  which: (name: string) => string | null = (n) => Bun.which(n),
): CahierSpec {
  const declared = process.env.OKUDA_CAHIER?.trim();
  if (declared) {
    const { cmd, args } = declare(declared);
    return { cmd, args, source: "OKUDA_CAHIER" };
  }
  const found = which("cahier");
  if (found) return { cmd: found, args: [], source: "path" };
  return {
    error:
      "no cahier to run: build and install it (`just cahier-build`, `just install`) or set OKUDA_CAHIER to the command",
  };
}
