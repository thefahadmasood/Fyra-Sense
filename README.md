# Fyra-Sense

Turn any informal request into a clean, execution-ready prompt — and keep
getting better at it, every time.

Fyra-Sense is a self-evolving prompt-compiler you install once into your
AI coding agent. You type a request the way you'd say it to a person. It
figures out what you actually want, builds the structured prompt, hands the
work to the model, and **learns from your reactions** so the next prompt is
sharper.

## How it works

```
raw input → (reflex check) → keywords → category → task → role → prompt → handoff → feedback
```

- **Say it casually.** Any request, any language, any domain. No special
  syntax, no template to memorize.
- **It figures out what you want.** A fast **reflex lane** short-circuits the
  known patterns; everything else walks a graph of keywords → category →
  task → role.
- **It builds the prompt and makes the handoff.** The composed prompt is
  delivered to the model to execute — in the current session by default, or to
  a fresh session when you ask for one.
- **Always-on.** Pinned in your harness's memory file, it auto-loads at the
  start of every session and stays active through the whole session — no
  manual trigger.
- **It learns.** Your `accept` / `edit` / `discard` reaction (explicit, or
  inferred from what you do next) nudges the weights. A self-rectify pass
  keeps the graph honest between runs, so it grows *and* corrects itself.

## What you get

| | |
|---|---|
| **Install** | One command. Zero dependencies. Pure Node.js. |
| **Harnesses** | Claude Code, Codex CLI, OpenCode, Cursor |
| **Footprint** | A `sense/` skill tree + an appended standing instruction |
| **Telemetry** | Local only — a single `runs.jsonl` on your machine, git-ignored |

## Install

```bash
git clone <your-repo-url> Fyra-Sense
cd Fyra-Sense
node install.js --dry-run   # preview, writes nothing
node install.js             # install into every harness you have
```

The installer detects which of the four harness directories exist on your
machine, copies `sense/` into each, and writes that harness's always-on pin.
Absent harnesses are skipped, not errors. See **[INSTALL.md](INSTALL.md)** for
per-harness details and single-harness flags.

## Repo layout

```
Fyra-Sense/
├── install.js            # multi-harness installer (zero dependencies)
├── sense/                # the skill tree that gets copied into each harness
│   ├── SKILL.md          # pipeline spec the model reads
│   ├── references/       # prompt-crafting rules
│   ├── scripts/          # rectify + neural reflex logic
│   └── libraries/        # the self-evolving graph (JSON) + run log
├── README.md
├── INSTALL.md
├── CONTRIBUTING.md
└── LICENSE               # MIT
```

## Feedback loop

Every delivered prompt carries a one-line trace: `category → task → role`.
Respond with `accept`, `edited`, or `discarded` (or just act — it infers),
and the weights update on the spot. The libraries are the learning; the
`runs.jsonl` log is the audit trail and the seed for reconstruction.

## License

MIT — see [LICENSE](LICENSE).
