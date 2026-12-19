#!/usr/bin/env node
/*
 * Fyra-Sense multi-harness installer
 * ----------------------------------
 * Detects which supported LLM-agent harnesses are present on this machine,
 * copies the ./sense skill tree into each present harness's skill location,
 * and writes that harness's always-on instruction pin.
 *
 * Supported harnesses:
 *   - Claude Code   (~/.claude)          -> ~/.claude/skills/sense/  + CLAUDE.md pin
 *   - Codex CLI     (~/.codex)           -> ~/.codex/skills/sense/   + AGENTS.md pin
 *   - OpenCode      (~/.config/opencode) -> ~/.config/opencode/skills/sense/ + AGENTS.md pin
 *   - Cursor        (~/.cursor)          -> ~/.cursor/skills/sense/  + rules/sense.mdc pin
 *
 * Properties:
 *   - Pure Node.js, zero runtime dependencies (fs, path, os, crypto only).
 *   - Idempotent: every write is guarded by a skip-if-present check.
 *   - A harness that is absent on this machine is skipped, not an error.
 *   - Exit code is 0 on success and when a harness is simply not installed.
 *   - Non-zero only on a real write failure inside a detected harness.
 *
 * Usage:
 *   node install.js            # install into every detected harness
 *   node install.js --dry-run  # report what would change, write nothing
 *   node install.js --claude   # restrict to a single harness (or comma-list)
 */

"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");

const HOME = os.homedir();
const SOURCE = path.join(__dirname, "sense");

// ---------------------------------------------------------------------------
// Harness definitions
// ---------------------------------------------------------------------------
// Each entry describes where the skill lands, how to write the always-on pin,
// and a stable marker used to make pin writes idempotent.

function pinBlock(harnessName) {
  // Short, harness-neutral standing instruction. Told to the model on every
  // user turn so the sense pipeline stays active for the whole session.
  return [
    `## ${harnessName} — Sense (always-on)`,
    "",
    "On EVERY user prompt, run the `sense` skill first with the user's request as its",
    "argument, before producing any other answer. This keeps the compile pipeline",
    "(reflexes -> keywords -> category -> task -> role -> prompt -> handoff -> feedback)",
    "applied to all work. Sense writes its run log to the skill's libraries/runs.jsonl.",
  ].join("\n");
}

const HARNESS = {
  claude: {
    label: "Claude Code",
    detect: path.join(HOME, ".claude"),
    skill: path.join(HOME, ".claude", "skills", "sense"),
    pin: {
      // CLAUDE.md is Claude Code's global memory file; append a standing section.
      file: path.join(HOME, ".claude", "CLAUDE.md"),
      marker: "## Claude Code — Sense (always-on)",
      text: pinBlock("Claude Code"),
      mode: "markdown",
    },
  },
  codex: {
    label: "Codex CLI",
    detect: path.join(HOME, ".codex"),
    skill: path.join(HOME, ".codex", "skills", "sense"),
    pin: {
      file: path.join(HOME, ".codex", "AGENTS.md"),
      marker: "## Codex CLI — Sense (always-on)",
      text: pinBlock("Codex CLI"),
      mode: "markdown",
    },
  },
  opencode: {
    label: "OpenCode",
    detect: path.join(HOME, ".config", "opencode"),
    skill: path.join(HOME, ".config", "opencode", "skills", "sense"),
    pin: {
      file: path.join(HOME, ".config", "opencode", "AGENTS.md"),
      marker: "## OpenCode — Sense (always-on)",
      text: pinBlock("OpenCode"),
      mode: "markdown",
    },
  },
  cursor: {
    label: "Cursor",
    detect: path.join(HOME, ".cursor"),
    skill: path.join(HOME, ".cursor", "skills", "sense"),
    pin: {
      // Cursor project/global rules: an .mdc with frontmatter; alwaysApply makes
      // it active in every conversation.
      file: path.join(HOME, ".cursor", "rules", "sense.mdc"),
      marker: "alwaysApply: true",
      text: frontmatter(
        "---\nalwaysApply: true\ndescription: sense always-on pipeline\n---\n\n",
        pinBlock("Cursor")
      ),
      mode: "mdc",
    },
  },
};

function frontmatter(head, body) {
  return head + body + "\n";
}

// ---------------------------------------------------------------------------
// CLI flags
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const args = { dry: false, only: null };
  for (const a of argv.slice(2)) {
    if (a === "--dry-run" || a === "--dry") args.dry = true;
    else if (a === "--h") args.only = ["claude", "codex", "opencode", "cursor"];
    else if (a === "--help" || a === "-h") args.help = true;
    else if (a.startsWith("--")) {
      const v = a.slice(2);
      if (["claude", "codex", "opencode", "cursor"].includes(v)) {
        args.only = args.only || [];
        if (!args.only.includes(v)) args.only.push(v);
      }
    }
  }
  return args;
}

// ---------------------------------------------------------------------------
// Filesystem helpers (skip-if-present guards)
// ---------------------------------------------------------------------------

function dirExists(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}
function fileExists(p) {
  try { return fs.statSync(p).isFile(); } catch { return false; }
}

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

/** Recursively copy SOURCE -> dest. Skip a whole tree if dest/SKILL.md exists. */
function copySkill(src, dest, dry) {
  const actions = { copied: [], skipped: [] };
  if (fileExists(path.join(dest, "SKILL.md"))) {
    actions.skipped.push("SKILL.md present -> entire sense/ tree skipped");
    return actions;
  }
  for (const rel of walkRelative(src)) {
    const from = path.join(src, rel);
    const to = path.join(dest, rel);
    if (dry) { actions.copied.push(rel); continue; }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    actions.copied.push(rel);
  }
  // Bootstrap the live run log from the published seed if it is not present
  // (the seed is shipped empty; local telemetry writes live in runs.jsonl and
  // is git-ignored).
  const liveLog = path.join(dest, "libraries", "runs.jsonl");
  if (!fileExists(liveLog)) {
    const seed = path.join(dest, "libraries", "runs.seed.jsonl");
    if (dry) actions.copied.push("libraries/runs.jsonl (from seed)");
    else {
      fs.mkdirSync(path.dirname(liveLog), { recursive: true });
      fs.copyFileSync(seed, liveLog);
      actions.copied.push("libraries/runs.jsonl (from seed)");
    }
  }
  return actions;
}

/** Depth-first relative paths (posix separators) under dir. */
function walkRelative(dir) {
  const out = [];
  function rec(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) rec(full);
      else out.push(path.relative(dir, full).split(path.sep).join("/"));
    }
  }
  rec(dir);
  return out;
}

/**
 * Idempotently ensure the harness's pin block is present in pin.file.
 * - markdown mode: append a section if its marker is not already there.
 * - mdc mode: create/overwrite the rules file (it is self-contained).
 * Returns { written, reason }.
 */
function writePin(pin, dry) {
  if (pin.mode === "mdc") {
    if (fileExists(pin.file) && !dry && pin.marker) {
      const existing = fs.readFileSync(pin.file, "utf8");
      if (existing.includes("alwaysApply: true")) {
        return { written: false, reason: "sense.mdc already present -> skipped" };
      }
    }
    if (dry) return { written: true, reason: "dry-run: would write rules/sense.mdc" };
    fs.mkdirSync(path.dirname(pin.file), { recursive: true });
    fs.writeFileSync(pin.file, pin.text);
    return { written: true, reason: "wrote rules/sense.mdc" };
  }

  // markdown
  let existing = "";
  const hasFile = fileExists(pin.file);
  if (hasFile) existing = fs.readFileSync(pin.file, "utf8");
  if (existing.includes(pin.marker)) {
    return { written: false, reason: "pin marker already present -> skipped" };
  }
  if (dry) return { written: true, reason: "dry-run: would append pin to " + path.basename(pin.file) };
  fs.mkdirSync(path.dirname(pin.file), { recursive: true });
  const sep = existing.length && !existing.endsWith("\n") ? "\n" : "";
  fs.writeFileSync(pin.file, existing + sep + "\n" + pin.text + "\n");
  return { written: true, reason: "appended pin to " + path.basename(pin.file) };
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------
function main() {
  const args = parseArgs(process.argv);

  if (args.help) {
    console.log(USAGE);
    process.exit(0);
  }

  if (!dirExists(SOURCE)) {
    console.error("ERROR: source skill tree not found at " + SOURCE);
    process.exit(2);
  }

  const keys = args.only && args.only.length ? args.only : Object.keys(HARNESS);
  const report = [];
  let hardFail = false;

  for (const key of keys) {
    const h = HARNESS[key];
    if (!h) {
      report.push({ harness: key, status: "unknown-harness", skipped: true });
      continue;
    }
    const row = { harness: key, label: h.label };

    if (!dirExists(h.detect)) {
      row.status = "absent";
      row.skipped = true;
      row.detail = h.detect + " not found on this machine -> skipped";
      report.push(row);
      continue;
    }

    row.status = "present";
    try {
      const skill = copySkill(SOURCE, h.skill, args.dry);
      row.skill = skill;
      const pin = writePin(h.pin, args.dry);
      row.pin = pin;
      row.ok = true;
    } catch (err) {
      row.ok = false;
      row.error = err.message;
      hardFail = true;
    }
    report.push(row);
  }

  const summary = {
    ts: new Date().toISOString(),
    dryRun: args.dry,
    source: SOURCE,
    harnesses: report,
    exit: hardFail ? 1 : 0,
  };

  console.log(JSON.stringify(summary, null, 2));
  process.exit(summary.exit);
}

const USAGE = [
  "Fyra-Sense multi-harness installer",
  "",
  "Usage: node install.js [options]",
  "",
  "Options:",
  "  --dry-run       Report the actions that would run; write nothing.",
  "  --claude        Install only the named harness. Repeat or list:",
  "                  --claude, --codex, --opencode, --cursor",
  "  -h, --help      Show this help.",
  "",
  "Exit codes: 0 = success / all harnesses absent or installed cleanly;",
  "            1 = a write failed inside a detected harness;",
  "            2 = source skill tree missing.",
].join("\n");

if (require.main === module) main();

module.exports = { HARNESS, copySkill, writePin, walkRelative };
