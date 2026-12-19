const fs = require('fs');
const path = require('path');
const b = path.join(__dirname, '../libraries/');

// Thresholds for promotion
const MIN_OCCURRENCE = 3;
const MIN_CONFIDENCE = 0.9;

const runsRaw = fs.readFileSync(path.join(b, 'runs.jsonl'), 'utf8').trim().split('\n');
const reflexes = JSON.parse(fs.readFileSync(path.join(b, 'reflexes.json'), 'utf8'));

const chains = {}; // key: stringified kw set -> {cat, task, role, recipe, n, signals}

for (const line of runsRaw) {
    let o;
    try { o = JSON.parse(line); } catch (e) { continue; }
    if (!o.kw || !o.cat || !o.task || !o.role || !o.recipe) continue;

    // Sort keywords to ensure deterministic keys
    const kwKey = [...o.kw].sort().join('|');
    if (!chains[kwKey]) {
        chains[kwKey] = {
            kw: o.kw,
            cat: o.cat,
            task: o.task,
            role: o.role,
            recipe: o.recipe,
            n: 0,
            accepted: 0
        };
    }
    chains[kwKey].n++;
    if (o.signal === 'accept') chains[kwKey].accepted++;
}

const newArcs = [];
for (const key in chains) {
    const c = chains[key];
    const confidence = c.accepted / c.n;

    if (c.n >= MIN_OCCURRENCE && confidence >= MIN_CONFIDENCE) {
        // Check if already exists
        const exists = reflexes.arcs.some(a => a.trigger.sort().join('|') === key);
        if (!exists) {
            newArcs.push({
                trigger: c.kw,
                resolution: {
                    cat: c.cat,
                    task: c.task,
                    role: c.role,
                    recipe: c.recipe
                },
                cofires: [],
                confidence: parseFloat(confidence.toFixed(2))
            });
        }
    }
}

if (newArcs.length > 0) {
    reflexes.arcs.push(...newArcs);
    fs.writeFileSync(path.join(b, 'reflexes.json'), JSON.stringify(reflexes, null, 2));
    console.log(JSON.stringify({ promoted: newArcs.length, arcs: newArcs }, null, 2));
} else {
    console.log(JSON.stringify({ promoted: 0 }, null, 2));
}
