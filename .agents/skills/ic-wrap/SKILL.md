---
name: ic-wrap
description: Close a substantive insurance-chat work session by recording what it changed — rewrite the brief (the memory file AGENTS.md points to) so it states where things stand now, and add the reasoning, measurements and decisions to the Hebrew archives in docs/ (decisions.md, env-and-ops.md, surense-integration.md, search-sources.md). Use this whenever Lea says /ic-wrap, "תעד", "תעדכן את התיעוד", "תעדכן את הבריף", "סכם את הסשן", "wrap up", or asks that what was done or decided this session be written down — and offer it unprompted when a session that changed code, made a product decision, measured something, or hit an environment trap is winding down. Not for committing (that is ic-commit) and not for editing the approved spec.
---

# Wrapping up an insurance-chat session

## Why this needs a procedure

This project's memory lives in two places that do different jobs:

- **The brief** (`insurance-chat-brief.md` in the memory directory) is read at
  the start of every session. Its job is to say *what is true now*: the running
  configuration, what is open, what is uncommitted, which traps bite. It is
  **rewritten**, not appended to.
- **The archives** (`docs/*.md`, in Hebrew, committed) hold *why*: the
  observation, the cause, the fix, the measurement, the decision and who made
  it. They are **appended to**, with dates, and old entries stay.

Every wrap that goes wrong goes wrong the same way: the two get mixed. The brief
grows into a run-by-run log that takes ten minutes to read and buries the
current state under history; or the brief and the archive drift until they
disagree (an item marked ✅ in `decisions.md` still listed as open in the
brief; a description line that says "as of" a date three sessions old). A
reader who meets two contradicting sources trusts neither. So the procedure is
mostly about routing each fact to the one place it belongs, then making the
brief and the archive agree.

## Step 1 — inventory the session

Before writing anything, list what this session actually produced. Sources, in
order of reliability:

1. **The conversation itself** — what you changed, what you measured, what Lea
   decided or rejected. Lea's decisions are the most valuable thing to record
   and the easiest to lose; capture her wording when the wording itself is the
   decision (a sentence she chose for the bot, a scope she drew).
2. **`git status --short` and `git diff --stat`** against the `gitStatus`
   snapshot from the start of the session. This catches changes you would
   otherwise forget, and tells you what is still uncommitted.
3. **Results files** from any eval or check you ran (`scripts/eval/results/`),
   for the exact numbers and the configuration they were measured on.

Sort what you find into these kinds — each has a home in Step 2:

- **Decision** — Lea chose, approved, or rejected something. Rejections
  matter as much as approvals: record what was rejected and why, so it is not
  proposed again.
- **Change shipped** — code, prompt, or eval behaviour that is different now.
- **Measurement** — a number, *with* the configuration it was measured on
  (chat model, judge model, case count, how many runs). A number without its
  configuration cannot be compared to the next one, and this project changes
  models often.
- **Correction** — something an earlier session wrote down that turned out to
  be wrong. These are easy to skip and expensive to leave, because the wrong
  version keeps getting read.
- **Environment lesson** — a trap in NetFree, env vars, the dev server,
  Supabase, provider quirks.
- **Working rule from Lea** — how she wants the agent to behave from now on
  ("don't run X without asking", "always Y").
- **Still open** — what was found and not finished.

If the session was a quick question or a read-only look, say so and stop. A wrap
with nothing to record should not manufacture a revision.

## Step 2 — route each item to its one home

| Kind | Home |
|---|---|
| Product / answer-policy decision, prompt change, eval finding | `docs/decisions.md` — a new revision (Step 3) |
| Model or provider change | `docs/decisions.md` → `## מודלים — היסטוריה`, plus a line in the revision |
| Open item / item resolved | `docs/decisions.md` → `### ⚠️ חוב פתוח` |
| Environment, tooling, ops, cost, eval mechanics | `docs/env-and-ops.md`, under the topic's section |
| Surense / Make finding (scope, endpoint, field) | `docs/surense-integration.md`, in the numbered section it belongs to |
| Live-search sources | `docs/search-sources.md` |
| Lea's working rule for the agent | its own memory file (Step 5), not the brief |
| Where things stand now | the brief (Step 4) |
| A stable fact AGENTS.md states (command, version lock, prohibition, skill list) that changed | `AGENTS.md` — rarely (Step 6) |

Each fact is written in full **once**, in its home. Elsewhere, point to it
("ר' רוויזיה 10.11.2026 (ב')") rather than restating it — two full copies are
how drift starts.

`docs/characterization.md` is the approved spec. Do not edit it, even when it is
plainly stale. Add the staleness to `חוב פתוח` with "טעון אישור לאה", which is
how §7 and §13 are already handled.

## Step 3 — write the archive entries

Archives are written **in Hebrew**, matching the existing text. Code
identifiers, file paths, model names and env var names stay in Latin script
inside backticks. Use the session's actual date (from the environment, as
DD.MM.YYYY), never "today" or "yesterday".

### A revision in `decisions.md`

Revisions live under `## מדיניות תשובות — כל הרוויזיות לפי סדר`, oldest first,
and the new one goes directly **above** `### ⚠️ חוב פתוח`. Heading:

```
### רוויזיה DD.MM.YYYY — <what happened, specifically>
```

If a revision with that date already exists, add the next Hebrew letter in
parentheses: `(ב')`, `(ג')`. Read the previous revision before writing — it
shows the house style better than any description.

A good revision answers, in roughly this order and only where it applies:

- **What was observed** — the symptom, where, on which configuration.
- **The cause** — and the theories ruled out on the way, briefly, because the
  next person to hit the symptom will try the same ones.
- **What changed** — with file paths and function names, so it can be found.
- **How it was verified** — and how strong that evidence is. Say so when a
  sample is too small to tell "fixed" from "didn't occur" (the 10.11 (ג')
  revision does this well). Say "לא הורץ eval אחרי השינוי" when that is true.
- **Lea's decision**, attributed ("לבקשת לאה", "החלטת לאה"), and anything she
  rejected, with "לא להציע שוב" where she said so.
- **What is still open** from this thread.

Do not paste whole results files or long transcripts; the revision carries the
numbers that matter and the conclusion they support.

### `חוב פתוח`

Add new open items. For items this session resolved, keep the line and mark it
`✅ … — תוקן DD.MM.YYYY` with a pointer to the revision, rather than deleting it
— the archive is a history. Check every item the session touched; an item left
open after it was fixed is exactly the drift this skill exists to prevent.

### `env-and-ops.md` and the others

Add under the existing section for the topic, with the date in the sub-heading
(`### <topic> (DD.MM.YYYY)`). If a newer finding supersedes an older paragraph
there, say so at the old paragraph ("הוחלף DD.MM.YYYY — ר' למטה") rather than
silently leaving both.

## Step 4 — rewrite the brief

Read the current brief in full first. Then write a new version of it — you are
replacing the document, not adding a section at the bottom.

**Target:** a reader who opens it cold should know within two minutes what
configuration is running, what is open and in what order, what is uncommitted,
and which traps will bite them. That is roughly one long screen. Everything
that explains *how we got here* belongs in the archive and gets a one-line
pointer.

**Before you remove anything from the brief, confirm it already exists in an
archive.** The brief has sometimes been the only written copy of a finding.
If it is not in `docs/`, move it there first (Step 3), then cut it.

Shape, in English (the brief is written in English):

```
State of insurance-chat on **YYYY-MM-DD**. <one line on what this file is>

**Running configuration.** CHAT_MODEL, SUMMARY_MODEL, EVAL_JUDGE_MODEL, what is
live, the last measured baseline (with its configuration) — pointer to revision.

**This session.** Two or three sentences: what changed and what was decided.
Pointer to the revision(s).

**Open, in priority order.** Numbered 1..N with no gaps, matching `חוב פתוח`.
Items needing Lea's decision say so.

**Uncommitted.** What is in the working tree, and that ic-commit is the way
to commit it.

**Traps worth knowing every session.** Only the ones that still bite.
```

Then fix the frontmatter and the index:

- The `description` line must carry the new date. Leave the other metadata
  fields (`originSessionId`, `modified`, `node_type`) as they are; the harness
  maintains them.
- Update the brief's line in `MEMORY.md` so its date matches.

Finally, read the new brief side by side with `חוב פתוח`. Every open item in
one should be open in the other, and nothing should be ✅ in one and open in
the other.

## Step 5 — working rules become their own memory

If Lea set a rule for how the agent should work ("don't run the eval without
asking", "talk to me in Hebrew"), it goes in its own memory file of type
`feedback`, with **Why:** and **How to apply:** lines, and a pointer line in
`MEMORY.md`. Check first whether an existing memory already covers it — update
that one instead of adding a near-duplicate. These rules do not go in the brief,
because the brief is rewritten each session and a rule written there can be
dropped by the next rewrite.

## Step 6 — AGENTS.md, only for stable facts

AGENTS.md is checked in and is meant to hold what does not change from session
to session. Touch it only when one of its stated facts is now wrong — a new npm
script, a changed version lock, a new hard prohibition, a skill added or
removed (keep the "Existing skills" line accurate). Current state never goes
there; it says so itself.

## What never goes into any of these files

- **Personal data.** No customer names, ID numbers, emails, phone numbers, or
  real CRM values. The docs are committed, and "no personal data at rest" is a
  spec decision. Describe a CRM finding by its shape ("the field holds the
  accumulated balance"), not by someone's balance. If you notice personal data
  already sitting in a doc, do not remove it on your own — tell Lea where it is.
- **Secrets or env values.** An env var may be named, and its presence or length
  noted, never its value. `.env*` is not readable here in any case.
- **Guesses presented as findings.** If the cause was not confirmed, write
  "השערה" and what would confirm it.

Wrapping up does not need new measurements. Do not run `npm run eval` to get a
fresher number for the archive — it costs real money and needs Lea's explicit
yes in that turn (see the memory rule).

## Step 7 — check and report

```bash
git diff --stat -- docs/ AGENTS.md
```

Read your own diff of the docs: new revision in the right place, dates absolute,
no duplicated paragraphs, Hebrew intact (no mojibake from a shell write — use
the Edit/Write tools for Hebrew text, not `echo` or `sed`).

Do not commit. The wrap usually lands on top of other uncommitted work, and
`ic-commit` is the skill for separating it; offer it as the next step.

Report to Lea **in Hebrew**, briefly:

1. What was recorded, and where — by file and section heading.
2. What changed in the brief — especially items closed or reordered.
3. Anything waiting for her decision (spec staleness, open choices, personal
   data you noticed in a doc).
4. That nothing was committed, and the offer to run ic-commit.
