import { describe, expect, test } from "bun:test";
import { DELIMITER_FILES, hrLines, increases, isDelimiterFile } from "../scripts/hr-lint";

describe("hr-lint — what counts as a horizontal rule", () => {
  test("the three spellings, and the spaced forms", () => {
    expect(hrLines("text\n\n---\n")).toEqual([3]);
    expect(hrLines("text\n\n***\n___\n")).toEqual([3, 4]);
    expect(hrLines("text\n\n- - -\n* * *\n")).toEqual([3, 4]);
  });

  test("a frontmatter fence is not a rule — and only the TOP fence is skipped", () => {
    const doc = "---\ntype: Brief\n---\n\n# H\n\n---\n";
    expect(hrLines(doc)).toEqual([7]); // the closing fence is frontmatter, the later one is a rule
  });

  test("a rule inside a fenced block is content, never a break", () => {
    const doc = "text\n\n```sh\n---\n```\n\n---\n";
    expect(hrLines(doc)).toEqual([7]);
  });

  test("a setext underline is not a rule (it has text above it; the grammar decides)", () => {
    // `---` directly under text is an h2 underline. The lint counts the token; the
    // renderer's pre-pass is what neutralises the ambiguity — the reason the guide
    // discourages the spelling at all.
    expect(hrLines("Title\n---\n")).toEqual([2]);
  });

  test("text, a table pipe row and a code span are not rules", () => {
    expect(hrLines("a - b - c\n|---|---|\n`---`\n")).toEqual([]);
  });
});

describe("hr-lint — the ratchet", () => {
  test("a gain is a finding; a removal is not; a hand is neither", () => {
    const verdicts = [
      { path: "docs/a.md", before: 2, after: 3 }, // gained
      { path: "docs/b.md", before: 4, after: 1 }, // removed — allowed
      { path: "docs/c.md", before: 2, after: 2 }, // untouched count
    ];
    expect(increases(verdicts)).toEqual([{ path: "docs/a.md", before: 2, after: 3 }]);
  });

  test("templates and registers are exempt — a rule there is a delimiter", () => {
    expect(increases([{ path: "decisions/TEMPLATE.md", before: 3, after: 5 }])).toEqual([]);
    expect(increases([{ path: "index.md", before: 0, after: 2 }])).toEqual([]);
    expect(increases([{ path: "docs/x.md", before: 0, after: 1 }])).toHaveLength(1);
  });

  test("the exemption list is paths, not names — a doc called index.md deep in the tree", () => {
    expect(isDelimiterFile("decisions/index.md")).toBe(true);
    expect(isDelimiterFile("docs/2026-01-01-index.md")).toBe(false);
    expect(DELIMITER_FILES.length).toBeGreaterThan(2);
  });
});

describe("hr-lint — a move is not a disturbance", () => {
  // The ratchet measures *increase*, so a document that changed address must be
  // measured against the document it used to be. Measured 2026-12-30: archiving a
  // settled brief reported its one grandfathered rule as new, because
  // `git show <base>:<new path>` has nothing to answer with.
  test("the increase test is about the count, not the path", () => {
    const moved = { path: ".archive/briefs/x.md", before: 1, after: 1 };
    expect(increases([moved])).toEqual([]);
    // …and the gate still fires when the count really rose after the move.
    expect(increases([{ path: ".archive/briefs/x.md", before: 1, after: 2 }])).toHaveLength(1);
  });
});
