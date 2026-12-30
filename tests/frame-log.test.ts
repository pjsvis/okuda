import { describe, expect, test } from "bun:test";
import { DEFAULT_TRACE_DIR, chooseLogs, disagreements, parseLog, type Reading } from "../scripts/frame-log";

/** ── The frame trace, read back ──
 *
 *  The control is a real trace from a real launch (2026-12-30, the pty smoke
 *  runs), so the parse is pinned to the lines the TUI actually writes rather than
 *  to lines this test invented. Then the comparison, which is the reason the
 *  reader exists: two panes are not a comparison until they report the same facts.
 */

const LIGHT = [
  "2026-12-30T03:27:17.665Z render width=80 maxline=78 lines=498",
  "2026-12-30T03:27:17.683Z card light — on #ffffff: dark ink 1.55:1 vs light ink 10.89:1",
  "2026-12-30T03:27:18.001Z paint cols=80 rows=24 tty=80x24 render=80 scroll=0",
].join("\n");

const DARK_OTHER_PANE = [
  "2026-12-30T03:31:02.100Z render width=129 maxline=127 lines=498",
  "2026-12-30T03:31:02.120Z card dark — on #221f1c: dark ink 10.60:1 vs light ink 1.50:1",
  "2026-12-30T03:31:02.400Z paint cols=129 rows=30 tty=129x30 render=129 scroll=0",
].join("\n");

describe("frame-log — the control is a real trace", () => {
  test("the card line is the chooser's own receipt", () => {
    expect(parseLog(LIGHT).card).toEqual({ name: "light", why: "on #ffffff: dark ink 1.55:1 vs light ink 10.89:1" });
  });

  test("geometry, render width, maxline and the paint count", () => {
    const r = parseLog(LIGHT);
    expect(r.cols).toBe(80);
    expect(r.rows).toBe(24);
    expect(r.renderWidth).toBe(80);
    expect(r.maxline).toBe(78);
    expect(r.paints).toBe(1);
    expect(r.tty).toBe("80x24");
  });

  test("a trace with no card line did not choose a card, and says so", () => {
    const r = parseLog("2026-12-30T03:00:00.000Z paint cols=80 rows=24 tty=0x0 render=80 scroll=0");
    expect(r.card).toBeNull();
    expect(r.maxline).toBeNull();
  });
});

describe("frame-log — the differences that invalidate a visual comparison", () => {
  const same = (over: Partial<Reading>): Reading => ({ ...parseLog(LIGHT, "a.log"), file: "b.log", ...over });

  test("same facts in both panes: nothing to report", () => {
    expect(disagreements(parseLog(LIGHT, "a"), parseLog(LIGHT, "b"))).toEqual([]);
  });

  test("two different cards is the first thing to say, not the last", () => {
    const d = disagreements(parseLog(LIGHT, "a"), parseLog(DARK_OTHER_PANE, "b"));
    expect(d[0]).toContain("card: light vs dark");
    expect(d.join(" ")).toContain("render width: 80 vs 129");
  });

  test("a launch that never painted is not a rendering", () => {
    const d = disagreements(parseLog(LIGHT, "a"), same({ paints: 0 }));
    expect(d.join(" ")).toContain("no paint");
  });
});

describe("frame-log — the no-argument form", () => {
  const e = (program: string, n: number, mtimeMs: number) => ({ path: `/tmp/${program}-${n}.log`, program, mtimeMs });

  test("the newest trace per HOST, not the newest two traces", () => {
    // A restarted pane leaves two files for one host; the interesting pair is the
    // latest of each, and taking the latest two would compare a host with itself.
    const chosen = chooseLogs([e("rex", 1, 100), e("rex", 2, 300), e("herdr", 1, 200)]);
    expect(chosen).toEqual(["/tmp/herdr-1.log", "/tmp/rex-2.log"]);
  });

  test("one host, one file: it still reads rather than refusing", () => {
    expect(chooseLogs([e("ghostty", 9, 50)])).toEqual(["/tmp/ghostty-9.log"]);
  });

  test("the default directory is the literal the hint prints", () => {
    // Measured 2026-12-30: `os.tmpdir()` is /var/folders/… on macOS, so a reader
    // defaulting there looked somewhere no pane had written. The hint and the
    // default have to be the same string or the no-argument form is a dead end.
    expect(DEFAULT_TRACE_DIR).toBe("/tmp/okuda-frames");
  });
});
