# PE Guidance Digest — Sense reference

Curated 2026-12-18 from public guidance: Anthropic (claude.com blog), OpenAI (developers.openai.com docs), Google (docs.cloud.google.com). Deduped; source tags per rule. Consult this when crafting the final prompt artifact.

## Core (all three providers agree)

- **[A,O,G] Clear instructions**: state outcome, length, format, style explicitly. "If a colleague with minimal context would be confused, the model will be."
- **[A,O,G] Few-shot examples**: include 1-5 input/output examples showing desired style/structure. Relevant + diverse.
- **[A,O,G] Structure with delimiters**: separate instructions / context / examples / input with headers or tags (Markdown headers, XML tags). Delimiters prevent content from bleeding into instruction space.
- **[A,O] Role definition**: assign an expert role/persona; define what "done" looks like.
- **[A,G] Provide reference context**: grounding data, tables, source text near the end of the prompt.
- **[A,O,G] Iterate**: first prompt rarely perfect; test, measure, refine.

## Anthropic (Claude) specific

- **[A] Lead with direct action verbs**: "Write", "Analyze", "Create". No preamble.
- **[A] Prefill the response**: start the output with the desired format (e.g., open JSON) to force structure and skip conversational filler.
- **[A] TO, not NOT-TO**: instruct what to do, not what to avoid.
- **[A] Chain-of-thought**: ask for step-by-step reasoning for multi-step problems.
- **[A] Prompt chaining**: split complex work into sequential focused prompts.
- **[A] Allow uncertainty**: explicitly permit "I don't know" to reduce fabrication.
- **[A] Selective techniques**: apply only what the task needs; avoid over-engineered long prompts.

## OpenAI specific

- **[O] Layer structure**: high-level rules first, detailed sections after; important instructions at start (and repeat after long context blocks).
- **[O] Split complex tasks into subtasks**: decompose multi-part problems into steps.
- **[O] Give time to think**: reasoning passes for hard problems.
- **[O] Tailor to model type**: reasoning models need high-level goals; instruction models need explicit output specs.
- **[O] Agentic tasks**: instruct to plan extensively, resolve fully, explain notable tool calls.
- **[O] Place reusable content before variable input**: stable instructions first (caching + consistency).

## Google specific

- **[G] Components**: task (required) + system instructions + few-shot + contextual info + iterative updates.
- **[G] Safety**: state safety expectations explicitly for sensitive domains.

## Sense prompt-crafting rules (derived)

1. Final artifact = LLM-agnostic structured text (no provider-specific syntax; XML tags are portable enough; prefill is Claude-only → use "start your answer with" instead).
2. Anatomy: **Role** (from roles library) → **Task** (structured, from tasks library) → **Context/Inputs** (keywords + user material) → **Output spec** (format, length, constraints) → **Uncertainty clause** (what to say when data is missing).
3. Action-verb lead. Few-shot only when the task is style-sensitive (creative/writing).
4. One prompt = one focused task; chain when task library marks it multi-part.
5. Keep under ~500 words unless task demands more.

## Refresh note

Re-digest when any provider materially updates its guidance (check claude.com/blog, developers.openai.com, docs.cloud.google.com). Last refresh: 2026-12-18.
