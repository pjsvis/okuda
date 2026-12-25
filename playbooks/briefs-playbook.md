---
type: Playbook
callsign: PLY-BRIEFS
---

# Briefs Playbook

**Date:** 2026-08-20

## What a Brief Is

A brief is the **record of intent** for a piece of work: what we will do, why, what "done" means, and what to watch out for. It is written before the work; the work is the execution of the brief. ADRs and debriefs on the same subject **reference** it — they do not derive from it. An ADR records a choice made *during* the work, a debrief records what happened *after* it, and neither follows from the brief's intent. The difference matters: a decision is a judgement made under what you knew at the time, not a consequence of the plan.

Every brief is a single `.md` file in `briefs/`.

**A brief is written for a *promoted* idea.** The intake gate is
`docs/ideas.md`: an idea is staged there, costs one line, and names its
**trigger** — the observation that would make it worth doing. The gate exists
because a brief is a *promise*, and a promise is the wrong container for an
idea: it carries a work plan, preconditions and acceptance criteria, so writing
one is a commitment, so every idea became one, so 59 of 71 live briefs sat at
`open`. A brief may still be written without a ledger entry when the warrant is
an operator call or a defect — but that is a choice, and it should read as one
(`ADR-IDEA-LEDGER-064`).

## Naming Convention

Every brief is named `YYYY-MM-DD-brief-slug.md`. Strictly date-first.

**Why this is non-negotiable:**

- Briefs are the record of intent; ISO date strings sort lexically = chronologically, so `ls briefs/` is a timeline — cadence and gaps in intent are visible by simple inspection, no tooling required.
- The literal `brief` token keeps the document recognisable when its filename is quoted out of context (ADR Related sections, debriefs, commit messages).

Example: `briefs/2026-08-20-brief-project-initialisation.md`

## Format

```markdown
# Brief: [Title]

**Date:** YYYY-MM-DD
**Status:** [Open | In Progress | Done]

---

## Context

At most three sentences — what we assumed, what is wrong, what it costs. The
warrant, not the argument; the argument is the body.

**The header keeps the single-line identity fields only.** A field whose value
needs more than one line — a long `TD`, a `Lineage`, a `Grounding` — is a `##`
section, because consecutive field lines render as ONE paragraph: the header
absorbs every value that follows it and the whole block becomes a wall the
reader cannot step over. Measured 2026-10-08: the header pattern alone was
four of the five tallest walls in the corpus.

## Objective

One sentence. What are we doing and why?

## Evidence

The measurement that gates the work — a table or a list, never a paragraph. If
nothing was measured, say so.

## Scope

**In:** what this work covers
**Out:** explicit exclusions — named so scope creep has nowhere to hide

## Preconditions

- [ ] What must already exist or be verified before starting.
      Verify, do not assume. If a precondition fails, stop and report.

## Work Plan

1. [ ] Ordered, checkable steps

## Acceptance Criteria

* Testable statements. The brief is Done when all are true —
  by inspection or by command, not by vibes.

## Notes

Constraints, risks, known pitfalls, barnacles — anything the executor
needs in order to avoid known issues. Decisions made *during* execution
do not belong here; they go to ADRs (`playbooks/decisions-playbook.md`).
```

## Writing Rules

- One brief per deliverable. Phased or multi-deliverable work is coordinated in td (`td epic create`), not in extra-large briefs — each phase's deliverable still gets its own brief.
- If the work came from an idea, that idea is **promoted** — promoted in the
  ledger (`docs/ideas.md`), not merely remembered.
- The objective must be specific: "explain why flat code improves LLM comprehension", not "write about AI".
- No ambiguous language: "should", "maybe", "consider" are banned. State what will happen.
- Acceptance criteria are testable by inspection or command.
- Preconditions are verified before work starts — that is their entire point.
- If acceptance depends on distribution or publishing steps, those steps are acceptance criteria.

## Executing a Brief

1. **Review** the brief before starting.
2. **Verify** every precondition. A failed precondition halts the brief.
3. **Check off** plan items as they complete.
4. **Record** significant choices made during execution as ADRs (`decisions/NNN-*.md`).
5. **Update** Status to `Done` only when all acceptance criteria hold.
6. **Sync** the registry: the `briefs/INDEX.jsonl` entry follows `open` → `in_progress` → `done` (see `playbooks/registry-playbook.md`).

## Phased Work

Multi-deliverable or phased work is coordinated in **td**, not in epic
files. td offers two distinct constructs — pick by what you need:

- **`td ws`** (work session) — the coordination tool for phased work:
  `td ws start "<initiative>"`, one issue per phase, `td ws tag` them,
  and `td ws handoff` carries shared state across sessions. Use this
  when phases are worked sequentially and each phase's deliverable gets
  its own brief.
- **`td epic create`** — a parent/child hierarchy for reporting and
  tree visualization. Use it when you need an umbrella over issues
  that may be worked independently; it does not provide session
  continuity.

td is the continuity system — it tracks implementation state (claimed,
in progress, handed off with remaining work) across sessions, which a
static document cannot. For most phased brief work, `td ws` is the
right tool. See `playbooks/td-playbook.md`.

## Archiving

Completed briefs move to `.archive/briefs/` — same filename,
checked in to git, excluded from Gloam search (`.archive` is
dot-prefixed; `rg`/`walkMarkdown` and `fd` both skip it). The INDEX entry
is removed on move (`just reg-sync-fix`) **and the archive tier keeps
its own** (ADR-ARCHIVE-RESOLUTION): `.archive/briefs/INDEX.jsonl`, reg-sync maintained,
feeds the resolver — `loadCallsigns` reads live + archive registries so
citations to completed work keep resolving after the move. Search and
silcrow discovery read live registries only; `EXCLUSIONS` states
`-g !.archive/**` so no future no-ignore switch silently un-hides the
permanent record into the work queue. A completed brief is work that
shipped; keeping it in `briefs/` makes the open list a graveyard.
The archive is the permanent record; the live list is the work queue.

**An idea demoted out of a brief is a rejection, not a parking.** `parked` means
*deferred, will revisit* and stays live (`ADR-ARCHIVE-BREADTH-063`); an idea that
is going back to the ledger as a line is not going to be worked, so its brief is
`rejected`, settles into `.archive/briefs/` on the normal ritual, and the ledger
entry carries the callsign — which is what keeps the citation resolving
(`ADR-IDEA-LEDGER-064`).

**What does not go in `briefs/` (ADR-017):**

- **Session handoffs** — "where was I?" is not "what will we build?"
  Ephemeral handoffs go to `td handoff`; rich context worth persisting
  goes to `docs/`. Never `briefs/`.
- **Raw research / pasted content** — a brief has frontmatter, a
  `# Brief:` title, a date, and a status. A paste of external content
  is research material; it goes to `docs/`. The INDEX enforces the
  shape; a raw paste fails the gate.
- **Debriefs** — "what happened and why?" is retrospective, not intent.
  Goes to `debriefs/`.

The test: if it answers "what will we build?" with a status and
acceptance criteria, it's a brief. If it answers anything else, it's
in the wrong folder.

## Review Checklist

Before committing a brief:
- [ ] Filename is `YYYY-MM-DD-brief-slug.md` (date-first — see Naming Convention)
- [ ] Objective is specific and actionable
- [ ] Scope has explicit exclusions
- [ ] Preconditions are realistic and verifiable
- [ ] Acceptance criteria are testable
- [ ] No ambiguous language ("should", "maybe", "consider")
- [ ] Registry entry exists and its status matches the brief

## Related

- `playbooks/registry-playbook.md` — index schema and sync workflow
- `playbooks/decisions-playbook.md` — where mid-execution choices go
- `playbooks/debriefs-playbook.md` — the retrospective that measures the brief against reality
