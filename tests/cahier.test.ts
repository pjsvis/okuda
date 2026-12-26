import { describe, expect, test } from "bun:test";
import { cahierArgs, resolveCahier } from "../src/cahier";

/** The export seam (the `77` actuator): which binary, and which argument. The
 *  ladder is the clone's, and it is a table here — the injection is what makes
 *  "PATH has nothing" a case a test can state. */
describe("cahier — the handover ladder", () => {
  test("an explicit declaration wins, and may carry arguments", () => {
    const saved = process.env.OKUDA_CAHIER;
    try {
      process.env.OKUDA_CAHIER = "bun scripts/html-package.ts --max-panels 40";
      expect(resolveCahier(() => "/usr/local/bin/cahier")).toEqual({
        cmd: "bun",
        args: ["scripts/html-package.ts", "--max-panels", "40"],
        source: "OKUDA_CAHIER",
      });
    } finally {
      if (saved === undefined) delete process.env.OKUDA_CAHIER;
      else process.env.OKUDA_CAHIER = saved;
    }
  });

  test("otherwise the convention on PATH answers", () => {
    const saved = process.env.OKUDA_CAHIER;
    try {
      delete process.env.OKUDA_CAHIER;
      expect(resolveCahier(() => "/usr/local/bin/cahier")).toEqual({
        cmd: "/usr/local/bin/cahier",
        args: [],
        source: "path",
      });
    } finally {
      if (saved !== undefined) process.env.OKUDA_CAHIER = saved;
    }
  });

  test("nothing anywhere → a refusal naming both remedies, never a silent no-op", () => {
    const saved = process.env.OKUDA_CAHIER;
    try {
      delete process.env.OKUDA_CAHIER;
      const spec = resolveCahier(() => null);
      expect("error" in spec).toBe(true);
      const msg = (spec as { error: string }).error;
      expect(msg).toContain("just install");
      expect(msg).toContain("OKUDA_CAHIER");
    } finally {
      if (saved !== undefined) process.env.OKUDA_CAHIER = saved;
    }
  });
});

describe("cahier — the argument", () => {
  test("the document is absolute, resolved against the reader's cwd", () => {
    // A relative path is a promise about someone else's working directory, and
    // the cahier resolves the document's references relative to the path it is
    // given (the launch-contract rule, one verb over).
    expect(cahierArgs("docs/help.md", "/silo")).toEqual(["/silo/docs/help.md"]);
    expect(cahierArgs("../other/x.md", "/silo/briefs")).toEqual(["/silo/other/x.md"]);
  });

  test("one argument, and no output path — the cahier owns its artefact's home", () => {
    // Two owners of where the artefact lands is two things to keep in step.
    expect(cahierArgs("/silo/docs/help.md", "/elsewhere")).toHaveLength(1);
  });
});
