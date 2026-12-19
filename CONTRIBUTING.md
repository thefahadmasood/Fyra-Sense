# Contributing to Fyra-Sense

Thanks for helping Fyra-Sense grow. This guide covers how to set up a
contribution, what we accept, and the ground rules that keep the shared
graph honest.

## Before you start

- Read [README.md](README.md) so the pipeline (raw input → keywords →
  category → task → role → prompt → handoff → feedback) makes sense.
- Search existing issues and pull requests first — most "new" ideas already
  have a thread.
- Pick a small, focused change. One graph edit, one harness fix, or one doc
  page beats a sprawling rewrite.

## Setting up

```bash
git clone <your-repo-url> Fyra-Sense
cd Fyra-Sense
node install.js --dry-run   # confirm the installer reports cleanly on your machine
```

There is **no build step and no package install**. The installer and the
scripts use only Node.js built-ins (`fs`, `path`, `os`, `crypto`). Node 18+
is all you need.

## What we accept

- **New reflex arcs** in `sense/libraries/reflexes.json` — a short-circuit
  for a repeated pattern, with its cofires wired in.
- **New roles / tasks / categories** in their library JSON, with the edges
  that connect them (the graph is the contract; isolated nodes are useless).
- **Prompt-recipe improvements** in `sense/libraries/prompts.json` that keep
  the `Role → Task → Context → Output spec → Uncertainty` shape.
- **New supported harnesses** in `install.js` (detection dir, skill path,
  pin file + marker, `markdown` or `mdc` mode).
- **Doc fixes** — README, INSTALL, examples, typos.

## What we do not accept

- Local telemetry. `sense/libraries/runs.jsonl` is machine-local, git-ignored,
  and never committed. Do not strip the seed and ship your own run history.
- Any change that adds a runtime dependency or a `node_modules` requirement.
  Fyra-Sense is dependency-free by design.
- Edits to the MIT `LICENSE`, or anything that compromises a user's system or
  machine.

## The ground rules

1. **The graph stays derivable.** Libraries are reconstructable from
   `runs.jsonl` + seeds. If your change adds a node or edge, add the edges
   that resolve it — do not leave orphans.
2. **Keep node/edge shapes stable.** Nodes are `{name, freq, weight}`;
   edges are `{from, to, w, n, last}`. Do not invent new required fields
   without updating `rectify.js`.
3. **Idempotent, safe to re-run.** Anything you touch in `install.js` must
   keep the skip-if-present guards. A second install must be a no-op.
4. **Run the rectify pass.** After touching the libraries, run
   `node sense/scripts/rectify.js` and confirm it reports no unclamped or
   stray edges. The self-rectify pass is what keeps the graph honest between
   runs.
5. **Test the installer.** `node install.js --dry-run` must exit `0` on a
   machine with none of the four harnesses, and must not duplicate an
   existing pin.

## Style

- Plain, LLM-agnostic text in prompts. No provider-specific syntax.
- One concept per commit. Commit messages lead with the change, not the tool.
- Follow the existing file layout in the README's repo-layout table; don't
  scatter new top-level folders.

## Submitting

1. Fork and branch: `git checkout -b <short-kebab-desc>`.
2. Commit with a clear message; run the checks above.
3. Open a pull request against `main`.
4. Link the issue it resolves and note which harnesses you tested.

Small, well-tested, and graph-consistent wins over fast and broad.
