// Sense self-rectify pass.
// Auto-fixes (structural invariants; always applied, logged to runs.jsonl as {event:'rectify'}):
//   1. clamp edge weights to [0.1, 1.0]
//   2. dedupe edges
//   3. remove stray kw:->cat: edges (invariant: kw->cat lives in keywords.json cats[] only)
//   4. wire orphan tasks/roles/recipes (no edges at all) with w:0.5 defaults
//   5. keyword affinity refinement from runs.jsonl:
//        observed cat resolutions add missing cats[] entries;
//        kw weight drifts toward evidence: 0.5 + 0.02 * (observed runs with that cat), clamped
// Report-only (curation candidates; user decides accept/discard):
//   - malformed runs.jsonl lines
//   - recipes never used (n == 0)
//   - stale edges (last > 30 days, w < 0.5) — decay/prune candidates
//   - multi-cat keywords (ambiguous affinity, needs weight split)
const fs = require('fs');
const b = __dirname + '/../libraries/';
const clamp = x => Math.min(1, Math.max(0.1, x));
const STALE_DAYS = 30;

const F = JSON.parse(fs.readFileSync(b + 'edges.json', 'utf8'));
const K = JSON.parse(fs.readFileSync(b + 'keywords.json', 'utf8'));
const T = JSON.parse(fs.readFileSync(b + 'tasks.json', 'utf8'));
const R = JSON.parse(fs.readFileSync(b + 'roles.json', 'utf8'));
const P = JSON.parse(fs.readFileSync(b + 'prompts.json', 'utf8'));
const C = JSON.parse(fs.readFileSync(b + 'categories.json', 'utf8'));
const runsRaw = fs.readFileSync(b + 'runs.jsonl', 'utf8').trim().split('\n');

const applied = [];
const candidates = [];
let E = F.e;

// 1. clamp
let clamped = 0;
for (const e of E) { const c = +clamp(e.w).toFixed(3); if (c !== e.w) { e.w = c; clamped++; } }
if (clamped) applied.push(`clamped ${clamped} edge weights`);

// 2. dedupe
const seen = new Set(); const deduped = [];
for (const e of E) { const k = e.from + '|' + e.to; if (!seen.has(k)) { seen.add(k); deduped.push(e); } }
if (deduped.length < E.length) applied.push(`deduped ${E.length - deduped.length} edges`);
E = deduped;

// 3. remove stray kw->cat edges
const stray = E.filter(e => e.from.startsWith('kw:') && e.to.startsWith('cat:'));
if (stray.length) { E = E.filter(e => !(e.from.startsWith('kw:') && e.to.startsWith('cat:'))); applied.push(`removed ${stray.length} stray kw->cat edges`); }

// 4. wire orphans (default adjacency: category of task from tasks.json, role->recipe default = recipe of that role if it exists, else strongest role)
const knownCat = new Set(Object.keys(C));
const taskCat = {}; for (const t of Object.keys(T)) { const v = T[t]; taskCat[t] = (v && (v.cat)) || null; }
const orphanT = Object.keys(T).filter(t => !E.some(e => e.to === 'task:' + t || e.from === 'task:' + t));
for (const t of orphanT) {
  if (taskCat[t] && knownCat.has(taskCat[t])) { E.push({ from: 'cat:' + taskCat[t], to: 'task:' + t, w: 0.5, n: 0, last: new Date().toISOString().slice(0, 10) }); applied.push(`wired orphan task ${t}`); }
}
const orphanR = Object.keys(R).filter(r => !E.some(e => e.to === 'role:' + r));
for (const r of orphanR) applied.push(`unwired role ${r} — needs task->role edges (no default)`);
const orphanP = Object.keys(P).filter(p => !E.some(e => e.to === 'recipe:' + p));
for (const p of orphanP) candidates.push(`unused recipe ${p} (no role->recipe edge)`);

// 5. keyword affinity refinement from runs
const kwCatHits = {}; // kw -> {cat: count}
let malformed = 0;
for (const line of runsRaw) {
  let o; try { o = JSON.parse(line); } catch { malformed++; continue; }
  if (!o.kw || !o.cat || o.cat === 'inferred-novel') continue;
  for (const t of o.kw) {
    (kwCatHits[t] = kwCatHits[t] || {})[o.cat] = (kwCatHits[t][o.cat] || 0) + 1;
  }
}
let kwUpdated = 0;
for (const [kw, cats] of Object.entries(kwCatHits)) {
  if (!K[kw]) continue;
  const cur = K[kw].cats || [];
  for (const c of Object.keys(cats)) {
    if (!cur.includes(c)) { cur.push(c); kwUpdated++; }
  }
  const top = Object.entries(cats).sort((a, b2) => b2[1] - a[1])[0];
  const target = +clamp(0.5 + 0.02 * (top ? top[1] : 0)).toFixed(3);
  if ((K[kw].weight ?? 0.5) !== target) { K[kw].weight = target; kwUpdated++; }
}
if (kwUpdated) applied.push(`refined ${kwUpdated} keyword affinities from ${runsRaw.length} runs`);
if (malformed) candidates.push(`${malformed} malformed runs.jsonl lines (audit log untouched — inspect manually)`);

// 5b. synonyms integrity: byVariant targets must exist as keyword nodes;
// canonical syns[] stays in sync with byVariant/byCanonical. Structural = auto-fix;
// a missing canonical node = report candidate.
const S = JSON.parse(fs.readFileSync(b + 'synonyms.json', 'utf8'));
S.byVariant = S.byVariant || {}; S.byCanonical = S.byCanonical || {};
let synFixed = 0;
for (const [v, c] of Object.entries(S.byVariant)) {
  if (!K[c]) { candidates.push(`synonym "${v}" -> missing canonical "${c}"`); continue; }
  K[c].syns = K[c].syns || [];
  if (!K[c].syns.includes(v)) { K[c].syns.push(v); synFixed++; }
  S.byCanonical[c] = S.byCanonical[c] || [];
  if (!S.byCanonical[c].includes(v)) { S.byCanonical[c].push(v); synFixed++; }
}
for (const c of Object.keys(S.byCanonical)) if (!K[c]) candidates.push(`synonym canonical "${c}" has no keyword node`);
if (synFixed) applied.push(`re-synced ${synFixed} synonym entries`);

// recipe node counters sync from edge counters, then never-used candidates
for (const p of Object.keys(P)) {
  const maxN = Math.max(0, ...E.filter(e => e.to === 'recipe:' + p).map(e => e.n || 0));
  if ((P[p].n || 0) !== maxN) { P[p].n = maxN; applied.push(`synced recipe ${p} n=${maxN}`); }
  if (!P[p].n) candidates.push(`recipe ${p} never used (n=0)`);
}
// candidates: stale edges
const now = Date.now();
for (const e of E) {
  if (e.last && now - new Date(e.last) > STALE_DAYS * 864e5 && e.w < 0.5) candidates.push(`stale edge ${e.from}->${e.to} (w=${e.w}, last=${e.last})`);
}
// candidates: multi-cat keywords
for (const [kw, v] of Object.entries(K)) if ((v.cats || []).length > 1) candidates.push(`multi-cat kw "${kw}" (${v.cats.join(', ')}) — consider per-cat weights`);

// 6. skip already-validated candidates: union of all {event:'validate'} lines in runs.jsonl.
// A validate line carries the exact candidate strings verified at that time; if the underlying
// state changes the candidate string changes too and gets re-flagged automatically.
const validated = new Set();
for (const line of runsRaw) {
  let o; try { o = JSON.parse(line); } catch { continue; }
  if (o && o.event === 'validate' && Array.isArray(o.verified)) for (const s of o.verified) validated.add(s);
}
if (validated.size) {
  const kept = candidates.filter(c => !validated.has(c));
  if (kept.length < candidates.length) applied.push(`skipped ${candidates.length - kept.length} already-validated curation candidates`);
  candidates.length = 0;
  candidates.push(...kept);
}

F.e = E;
fs.writeFileSync(b + 'edges.json', JSON.stringify(F, null, 1));
fs.writeFileSync(b + 'keywords.json', JSON.stringify(K, null, 1));
fs.writeFileSync(b + 'synonyms.json', JSON.stringify(S, null, 1));
fs.writeFileSync(b + 'prompts.json', JSON.stringify(P, null, 1));
fs.appendFileSync(b + 'runs.jsonl', JSON.stringify({ event: 'rectify', ts: new Date().toISOString(), applied, candidates }) + '\n');
console.log(JSON.stringify({ applied, candidates }, null, 1));
