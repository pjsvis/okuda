# The keymap — the whole keyboard, one reference

The canonical human reference for every key the control plane
listens to. The territory is code: the numbered actuators live in
`src/keygrammar.ts` (bindings as data) and `src/vectors.ts` (the
address space); the motions live in `src/tui.ts` (`decodeKey`). This
page is the map — and it is *refereed*:
`tests/keymap-doc.test.ts` asserts every binding row and every
pocket row against the code, in both directions. A binding that
moves without its row here is a red test, not a stale page.

The other surfaces, by role: the footer hints are the in-app
compression; `&alpha.md` is the orientation prose; this page is the
reference. One concept, one structure per surface.

## The two-digit grammar — the numbered actuators

The surface is 00–99, partitioned by actuator type — one shape rule,
zero exceptions (ADR-032): doubled pairs, the system talks; mixed
digits, the document moves. Two digits complete a token; there is no
timeout, and any non-digit cancels a pending token (the buffer is a
low-pass filter over actuator noise — see
`docs/keyboard-dogfood.md`).

Three kinds of numbered keys, told apart by who owns them. Verbs
are the machine's — bound in the grammar, the same in every
document, forever. The vectors are the document's — derived
from its references at render time, different in every document.
The pockets are the future's — reserved by key shape, silent until
bound.

### Bound verbs

The command set: what the instance DOES. A verb acts once — freeze,
edit, clone, exit; one keystroke, one effect, done. **No key carries
hidden state:** there is no mode to change what the keys that follow
mean (ADR-KEYMAP-SUBTRACTION-099). A key's unit is the key's.

| Token | Verb | Actuation |
| ----- | ---- | --------- |
| **03** | freeze | the document stays still; r re-renders on demand |
| **77** | cahier | this document as one HTML artefact, by the `cahier` binary (see below) |
| **88** | edit | this document, in the editor — at the line you're reading (code: the row; markdown: the heading you're under) |
| **99** | clone | this document becomes main of a new instance, via the host |
| **00** | exit | quit the control plane — the screen releases — the last press |

**`77` is the export**, and it is the third of the shelf: the document on
the glass, to one HTML artefact, by the `cahier` binary (`just install`
puts it on PATH; `OKUDA_CAHIER` overrides). It acts on **the document in
front of you** — a dereferenced render included — and the flash names the
file. Exporting the whole argument is `u` then `77`: the main document's
cahier carries its references as panels, so the difference between the
part and the whole is expressed by what you press, never by a mode.
`OKUDA_READONLY=1` retires it, because it writes a file.

`88` and `99` are the spawn pair, and they are doubled pairs on
purpose: `00` exits, `88` edits this document, `99` clones it. The
edit verb moved here from `09` on 2026-10-05 — `09` was a single-key
verb doing a spawn's job, and the two-key double is the lowest-effort
input on the number row (ADR-032). What `88` opens it in is a
*declaration*: `OKUDA_EDITOR`, then `EDITOR`, then the first of
`zed`, `code`, `cursor`, `subl` on PATH. A GUI editor is spawned
directly — it hands the file to a running app and returns, so no
terminal is spun up for it; a terminal editor (vi and friends) rides
the `ghostty-edit` integration, where a login shell can find it.

Both editors open at the line you were reading, when the editor's grammar
takes a line. A code file renders 1:1, so the viewport's top row is the
line; a markdown file resolves the heading whose section holds the
viewport, and forwards that heading's source line. The hint is derived
from the glass at the keypress — never written on the page, never stored —
so `ADR-LINE-IS-PROSE-078` holds: the address is the path, the line is
prose. An editor without a line grammar opens at the top, as before.

### The reserved pockets

The same zones, held unbound. Two pockets by key shape: 04–10, the
single-key verbs; 11 and 22–66, the doubled pairs — the lowest-effort
inputs on the number row, reserved precisely because they are easy
(ADR-032). A doubled pair is never an address; a mixed-digit pair is
never a verb. The actuator shelf fills from the right: `77` took the
first free double when the export landed (2026-12-25), because 7–8–9 sit
together under one hand and the export belongs beside the editor and the
clone, not adrift in the pocket.

| Token | State | Note |
| ----- | ----- | ---- |
| **01** | reserved | freed 2026-12-25 — the modes were a stride selector nobody dogfooded |
| **02** | reserved | freed 2026-12-25 — it cancelled `03` as a side effect |
| **04** | reserved | unassigned single-key verb |
| **05** | reserved | unassigned single-key verb |
| **06** | reserved | unassigned single-key verb |
| **07** | reserved | unassigned single-key verb |
| **08** | reserved | unassigned single-key verb |
| **09** | reserved | freed 2026-10-05 — the edit verb is the doubled pair `88` |
| **10** | reserved | freed 2026-10-05 — it never had an actuator to speak of |
| **11** | reserved | doubled pair — the actuator pocket, never a jump |
| **22** | reserved | doubled pair — the actuator pocket, never a jump |
| **33** | reserved | doubled pair — the actuator pocket, never a jump |
| **44** | reserved | doubled pair — the actuator pocket, never a jump |
| **55** | reserved | doubled pair — the actuator pocket, never a jump |
| **66** | reserved | doubled pair — the actuator pocket, never a jump |

Reserved means the press is acknowledged and does nothing —
reserved, not missing.

### The vectors

What the instance SHOWS — the only numbered keys that belong to the
document rather than the grammar.

Mixed digits 12–98 are the jump vectors — 80 addresses, silcrow 12
always first, the numbers dynamic and never authored. The paint
badge beside each reference states the number; the jump renders the
target clean and `u` unwinds. A dead reference fails honestly:
`§NN — no document to render`. The silcrow itself is explained in
`docs/2026-09-04-the-silcrow.md`.

## The motions — single keys

Mirrored by hand from `decodeKey` (`src/tui.ts`), unrefereed: the
motions are dispatch, stable, and not assignments under
discussion. They differ from the numbered keys in kind, not just
count — no buffer, no token; one key, one unit. The unit belongs
to the key, so the same press produces the same delta after any
prelude — a `03`, a jump, a `[[`: nothing remaps what j means.

| Key | Motion |
| --- | ----- |
| j / k | line down / up — the step |
| space / b | page down / up — one glass page, height − 1 (the less convention) |
| Ctrl-D / Ctrl-U | half page down / up — the vim convention |
| ↑ / ↓ | line down / up — slippy within |
| PgDn / PgUp | page down / up — the same page stride as space/b |
| } / { | paragraph down / up — the VI stride |
| ]] / [[ | frame down / up — the declared header-to-header jump |
| g / G | top / bottom |
| r | reload — re-render from source, re-anchored |
| u | back — pop the backstack (Backspace too) |
| q | quit — also Ctrl-C |
| ? | toggle the verbose hints row |
| ESC | cancel a pending token |

**Shift refines.** The bracket keys carry the whole vertical ladder, and the
modifier says which unit: unshifted the **coarse** one (`]]`/`[[` — frames,
header to header), shifted the **fine** one (`}`/`{` — paragraphs). `}` *is*
Shift+`]`, so the sequence a reader actually uses — `]]` then `}` — is one key
pressed three times in two shapes, with no hand travel at all. That is not a
mnemonic borrowed from vim; it is the keyboard's own layout paying for the
distinction.

**The paragraph stride is safe because paragraphs fit the glass.** `}`
lands on a paragraph *start*, and every paragraph shorter than the viewport is
wholly on the glass, so a stride can never hide a tail you had not read: the
leap is at most one glass (`tests/frames.test.ts` pins that). A paragraph
taller than the glass is a slab — past the **Saramago Barrier**, which the
authoring playbook already refuses — and the reader's answer is not a new key:
widen the viewport first (the stride grows with it), then split the paragraph
(an authoring fix, in the document where it belongs).

The bracket pair keeps the keyboard's own geometry: `]` is the right-hand
bracket, and right is forward for a left-to-right reader — the direction is
read off the hand rather than remembered from vim. It was legible all along;
what made it feel arbitrary was the modes standing between the press and its
effect (dogfood verdict, 2026-12-25: *"everything seems more sensible and
predictable now"*).

## The pocket ledger — where assignments are discussed

Candidates for the pockets, with their sources. Binding is a one-line
edit in the `KEYBINDINGS` table; a candidate graduates by being
wired, not by being agreed:

- **audio toggle** — from the TTS dogfood
  (briefs/2026-09-06-brief-tts-dogfood.md); natural for a doubled
  pair. Its own voice-binding questions are td-b4bae8's.
- **clutter-strip** — same brief; a render variant, likely a
  single-key verb.
- **brightness** — the luminance scalar, sequenced behind
  state-glyph tuning (td-b4bae8); binding arrives with the feature.
- **speak** — resisted as a test instrument (ADR-035); if it ever
  exists it is a bound actuator, never an ambient hook.

## Binding discipline

- **To admit** a binding: a dogfood session must have pressed it. The
  falsifier is *nobody pressed it in a month* — a binding whose only
  user is its own documentation is the default shape in keymap form.
  The modes are the worked example: specified as a taxonomy (line /
  page / paragraph / frame) before anyone pressed a key, and measured
  degenerate when someone finally did.
- **To bind** an unassigned token: one line in `src/keygrammar.ts`,
  move the row from pocket to bound here, `just test` referees. No
  ADR — binding is data.
- **To recycle** a reserved token back into the address pool: an
  ADR. ADR-032's discipline, non-negotiable — per-document recycling
  is ambiguity, and ambiguity is entropy.
- **To change a zone or the canon**: an ADR. The shape rule is the
  grammar's constitution (ADR-032, amended).

## Related

- ADR-031 — the main document; 00-10 verbs, 99 clone, the vectors
- ADR-032 — the doubled-pair canon; the pockets and their discipline
- ADR-021 — the numbering offset and its amendment history
- ADR-035 — why this page has no spoken shadow
- `docs/keyboard-dogfood.md` — the instrument that confirms these
  actuations, live
- `docs/2026-08-31-actuator-inputs.md` — the buffer state machine
- `docs/2026-09-04-the-silcrow.md` — the address, explained
