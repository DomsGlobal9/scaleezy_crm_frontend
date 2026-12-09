/**
 * Fails when files import each other in a loop (the engineering audit, 7 Dec; the same check as the backend's
 * src/scripts/support/check-import-loops.ts, which broke four such loops on 9 Dec).
 * A loop means one of the files is only half loaded when the other first runs. Counts every relative import, `await import()` and require() included;
 * `import type` is left out, as it is gone once compiled.
 *
 *   npm run check:loops                 (the app: src)
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? 'src');
const exts = (process.argv[3] ?? '.js,.jsx').split(',');
const skip = new Set((process.argv[4] ?? '').split(',').filter(Boolean));

const files = [];
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) {
      if (name === 'node_modules' || (dir === root && skip.has(name))) continue;
      walk(p);
    } else if (exts.includes(path.extname(name))) files.push(p);
  }
})(root);

const known = new Set(files);
const resolve = (from, spec) => {
  const base = path.resolve(path.dirname(from), spec);
  return [base, ...exts.map(e => base + e), ...exts.map(e => path.join(base, 'index' + e))].find(c => known.has(c)) ?? null;
};

// import ... from './x'  |  export ... from './x'  |  import './x'  |  import('./x')  |  require('./x')
const IMPORT = /(?:^|[\s;])(import|export)\s+(type\s+)?[^'";]*?from\s*['"](\.[^'"]+)['"]|(?:^|[\s;])import\s*['"](\.[^'"]+)['"]|(?:import|require)\s*\(\s*['"](\.[^'"]+)['"]\s*\)/gm;
const graph = new Map();
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const to = [];
  for (const m of src.matchAll(IMPORT)) {
    if (m[2]) continue; // import type / export type
    const r = resolve(f, m[3] ?? m[4] ?? m[5]);
    if (r) to.push(r);
  }
  graph.set(f, to);
}

// Tarjan: each group of two or more files that reach each other is one loop.
let counter = 0;
const index = new Map(), low = new Map(), stack = [], onStack = new Set();
const loops = [];
function visit(v) {
  index.set(v, counter); low.set(v, counter); counter += 1;
  stack.push(v); onStack.add(v);
  for (const w of graph.get(v) ?? []) {
    if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v), low.get(w))); }
    else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
  }
  if (low.get(v) === index.get(v)) {
    const group = [];
    let w;
    do { w = stack.pop(); onStack.delete(w); group.push(w); } while (w !== v);
    if (group.length > 1) loops.push(group);
  }
}
for (const f of files) if (!index.has(f)) visit(f);

const rel = (f) => path.relative(root, f).replace(/\\/g, '/');
if (!loops.length) {
  console.log(`No import loops (${files.length} files).`);
} else {
  for (const group of loops) {
    const inGroup = new Set(group);
    console.error('Import loop:');
    for (const f of group) console.error(`  ${rel(f)} -> ${(graph.get(f) ?? []).filter(x => inGroup.has(x)).map(rel).join(', ')}`);
  }
  console.error(`\n${loops.length} import loop(s). Move what both sides need into a file of its own, or pass it in.`);
  process.exitCode = 1;
}
