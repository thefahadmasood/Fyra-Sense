---
name: sense
description: Compile raw informal user input into an execution-ready LLM-agnostic prompt via self-evolving keyword/category/task/role/prompt libraries. Invoke with /sense <raw input>. Always-on: pinned in ~/.claude/CLAUDE.md, invoked on every user prompt (supersedes the prompter pin; the prompter skill folder is kept, only its always-on wiring is disabled).
---

# Sense

Pipeline: raw input → (reflex check) → keywords → category → task → role → prompt → handoff → feedback.
Libraries evolve from feedback (hybrid: auto-infer + explicit override).

## Invocation

`/sense <raw input>` — user's informal request, any language/domain.

## Neural Networking (Reflex Arcs)

Sense integrates "Reflex Arcs" — associative linked firing that bypasses standard procedural resolution for high-confidence patterns.

- **Reflexes**: Keyword-to-Chain mappings (triggers → resolution). If triggers match, short-circuit to the defined cat/task/role/recipe.
- **Cofires**: Secondary actions triggered by a reflex (e.g. "blink" analogy). These append specific constraints or sections to the prompt.
- **Lateral Gates**: Context-aware weight adjustments (e.g. if category is 'coding', boost 'architect' and 'debugger' roles, damp 'poet').

## Pipeline

### 1. Load
- Read `libraries/keywords.json`, `categories.json`, `tasks.json`, `roles.json`, `prompts.json`, `edges.json`, `reflexes.json`.
- Load `references/pe-guidance.md` (prompt-crafting rules).

### 1a. Reflex Check (Short-circuit)
- Match raw input / extracted keywords against `reflexes.json` arcs.
- If confidence > threshold (0.9): adopt resolution immediately.
- Apply associated Cofires to the prompt composition state.

### 2. Extract keywords
- LLM pass: pull 3-8 salient terms from raw input.
- Resolve variants via `libraries/synonyms.json` (`byVariant`): "make" → build, "tldr" → summarize, "patch" → fix. Independent keyword beats variant (a colliding raw word keeps its own node).
- Upsert each in keywords.json: existing → `freq += 1`; new → add with `freq: 1, weight: 0.5` (canonical, not the raw variant).
- **Merge test** (novel word, no variant-map hit): do the two words point the *same direction* — toward the same category hub / resolution family?
  - Same direction (e.g. "search" ≈ "find" → resolve-lookup) → attach as synonym: canonical's `syns[]` + synonyms.json `byVariant`; one node, one weight, one `cats[]`.
  - Different direction (similar-sounding, different resolution, e.g. "plan" scheduling vs "plan" design-ideation) → separate canonical nodes, even if they look alike.
- The category hub is the merge substrate: a variant belongs to the family whose hub it resolves to.
- Note novel keywords in the run log.

### 3. Resolve category
- kw→cat affinity lives in keywords.json `cats[]` (source of truth; not duplicated in edges.json). Sum affinity across extracted keywords' `cats[]` entries.
- Apply Lateral Gates: adjust weights based on the emergent context.
- Ties/ambiguity: let co-occurrence in this input decide (a keyword like "report" + "csv" → data-analysis beats writing).
- If best affinity < confidence floor (weight 0.3) → treat as novel category candidate; still proceed with closest, mark run `category: inferred-novel`.

### 4. Resolve task
- Within the resolved category, walk `category → task` edges; pick top-weight.
- Reconstruct the raw input into a structured task brief: goal, inputs/outputs, constraints, success criteria. This brief IS the structured task — if it's a pattern not in tasks.json, add it (`weight: 0.5`).

### 5. Assign role
- Walk `task → role` edges; pick by weight × trait-fit to the brief.
- Role = persona with traits; traits tell the prompt-craft pass how to shape the artifact.

### 6. Craft prompt
- Walk `role → prompt` recipe edges; use top recipe template.
- **Apply Cofires**: If a reflex arc or node triggered a cofire, inject the cofire's instruction block (from `reflexes.json`) into the appropriate section of the prompt (usually "Constraints" or "Output spec").
- Compose final artifact per pe-guidance "Sense prompt-crafting rules":
  **Role → Task → Context/Inputs → Output spec → Uncertainty clause**.
- LLM-agnostic: plain structured text, no provider-specific syntax.
- Novel recipe (no good match) → draft free-form per pe-guidance; add to prompts.json.

### 7. Handoff
- Present the prompt artifact in a fenced block labeled `SENSE PROMPT`, plus a one-line trace: `category → task → role` used.
- Sense makes the handoff itself: it passes the composed prompt to an LLM to execute. Default: in-session — the acting model adopts the composed prompt as its own instruction and produces the work. When the user's request explicitly asks for a new or different LLM session, the handoff goes to a new session (named subagent). The user's casual request is the handoff intent — no extra confirmation step.

### 8. Feedback capture (hybrid)

**Explicit**: if user types `accept`, `edited`, or `discarded` (+ optional note) about the delivered prompt → that signal wins.

**Auto-infer** from user's next action when no explicit word:
- prompt reused verbatim → `accept`
- prompt reworded/re-pasted with changes → `edited`
- prompt abandoned; user re-asks or changes direction → `discarded`
- next message unrelated → `unknown` (log-only, no weight change)

**Weight deltas** (apply to every edge on the run's chain; recipe delta applies to the prompt-recipe edge only):
| signal | chain edges | recipe edge |
|---|---|---|
| accept | +0.1 | +0.2 |
| edited | +0.05 | +0.1 |
| discarded | -0.1 | -0.1 |
| unknown | 0 | 0 |

- Bounds: clamp all weights to [0.1, 1.0]; increment `n` on every scored run.
- Edited runs: store the user's edited version in the run log (curation material).

**Log**: append one JSON line to `runs.jsonl`:
```json
{"ts":"ISO","input":"raw (trunc 120)","kw":["..."],"cat":"...","task":"...","role":"...","recipe":"...","signal":"accept|edited|discarded|unknown","explicit":true|false,"deltas":{...},"edited_version":"... (if edited)"}
```

## Libraries

JSON, global, live at `libraries/`. All nodes `{name, freq, weight}`; edges `{from, to, w, n, last}`.
Edge IDs are prefixed: `cat:X`, `task:Y`, `role:Z`, `recipe:W` (kw→cat affinity stays in keywords.json `cats[]`, no kw: edges).
Reconstruction: libraries are derivable from runs.jsonl + seeds — keep them in sync, trust runs.jsonl for audit.

## Self-rectify

After feedback logging, run the self-rectify pass (`scripts/rectify.js`) — the system grows AND corrects itself:

**Auto-applied** (logged to runs.jsonl as `{event:"rectify", applied, candidates}`):
- clamp edge weights to [0.1, 1.0]; dedupe edges
- remove stray `kw:→cat:` edges (invariant: kw→cat affinity lives only in keywords.json `cats[]`)
- wire orphan tasks (category-known) with `w:0.5` defaults
- keyword affinity refinement from runs.jsonl: observed resolutions add missing `cats[]` entries; weight drifts `0.5 + 0.02 × observed-runs`
- recipe node counters synced from in-edge `n` counters

**Report-only curation candidates** (user decides): never-used recipes, stale low-weight edges, multi-cat ambiguous keywords, malformed run lines.

**Validation**: when a batch of curation candidates is examined and dismissed (dry-run verdict, user decision, etc.), append a `{event:"validate", verified:[...exact candidate strings]}` line to runs.jsonl. Rectify takes the union of all validate lines and skips any candidate whose string matches — no re-flagging. State change → string change → auto-re-flag.

Growth (upserts) without rectification drifts the graph; rectify keeps every future run honest.

## Boundaries

- prompter is disabled on all ends (always-on rule removed from `~/.claude/CLAUDE.md`, get-ready probe now checks sense) — its skill folder `~/.claude/skills/prompter/` is kept intact and still available on explicit `/prompter` invocation. sense is the always-on pipeline.
- Output prompts are user-side artifacts; no auto-journaling/ledger effects.
- Handoff is automatic (user's request = handoff intent). Escalation rule: default execution is in-session; a new/different LLM session only when the user's request itself asks for one.
