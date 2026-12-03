// Fails if any file under src/ui or src/fx contains a "%" character.
// Rule from .kiro/steering/risk-communication.md: no bare percentages in user-facing text.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const roots = ['ui', 'fx'].map((d) => join(import.meta.dirname, '..', 'src', d));
const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (!/\.test\.ts$/.test(name)) files.push(p);
  }
}
roots.forEach(walk);

const hits = [];
for (const file of files) {
  readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (line.includes('%')) hits.push(`${relative(process.cwd(), file)}:${i + 1}: ${line.trim()}`);
    });
}

if (hits.length) {
  console.error('Bare "%" found in src/ui or src/fx (show "k of N runs" instead):\n' + hits.join('\n'));
  process.exit(1);
}
console.log(`lint-percent: ${files.length} files in src/ui and src/fx, no "%" found.`);
