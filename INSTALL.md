# Installing Fyra-Sense

Fyra-Sense ships as a self-contained skill tree plus a single dependency-free
installer (`install.js`). The installer detects which supported harnesses are
present on your machine, copies the `sense/` skill into each one, and writes
that harness's always-on instruction pin.

## Requirements

- Node.js **18 or newer** (the installer uses only built-in modules:
  `fs`, `path`, `os`, `crypto`).
- No package installs, no `node_modules`, no network access.

## Quick start

```bash
# 1. get the repo
git clone <your-repo-url> Fyra-Sense
cd Fyra-Sense

# 2. preview what will change (writes nothing)
node install.js --dry-run

# 3. install into every detected harness
node install.js
```

The installer prints a JSON report — one row per harness with its status
(`absent`, `present`), the skill files copied, and whether the pin was written
or skipped.

## Supported harnesses

| Harness | Detect dir | Skill lands at | Always-on pin |
|---|---|---|---|
| Claude Code | `~/.claude` | `~/.claude/skills/sense/` | `~/.claude/CLAUDE.md` (appended section) |
| Codex CLI | `~/.codex` | `~/.codex/skills/sense/` | `~/.codex/AGENTS.md` (appended section) |
| OpenCode | `~/.config/opencode` | `~/.config/opencode/skills/sense/` | `~/.config/opencode/AGENTS.md` (appended section) |
| Cursor | `~/.cursor` | `~/.cursor/skills/sense/` | `~/.cursor/rules/sense.mdc` (`alwaysApply: true`) |

A harness that is **not** installed on your machine is skipped and is not an
error — the installer exits `0` in that case.

## Installing into a single harness

```bash
node install.js --claude       # Claude Code only
node install.js --codex        # Codex CLI only
node install.js --cursor       # Cursor only
node install.js --opencode     # OpenCode only
```

## What the installer does

1. **Detects** each harness by checking for its home directory.
2. **Copies** the whole `sense/` tree into the harness's skill location —
   skipped entirely if `SKILL.md` is already there (idempotent).
3. **Bootstraps** the live run log `libraries/runs.jsonl` from the shipped
   empty seed `runs.seed.jsonl` if it does not yet exist.
4. **Writes** the always-on pin for that harness — appended to the
   harness's memory file with a stable marker, so re-runs never duplicate it.

## Exit codes

| Code | Meaning |
|---|---|
| `0` | Success. Every detected harness installed or skipped cleanly; absent harnesses are fine. |
| `1` | A write failed inside a detected harness (see the JSON report's `error`). |
| `2` | The `sense/` source tree is missing from the working directory. |

## Re-running

The installer is safe to run any number of times. Existing skills are left
untouched and existing pin sections are not re-appended.

## Uninstall

Remove the per-harness artifacts by hand: the `skills/sense/` directory in each
harness you installed into, the appended "Sense (always-on)" section in the
harness's memory file, and `~/.cursor/rules/sense.mdc` for Cursor.
