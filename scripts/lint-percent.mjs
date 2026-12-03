// Fails if any file under src/ui contains a "%" character.
// Rule from .kiro/steering/risk-communication.md: no bare percentages in user-facing text.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..', 'src', 'ui');
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
})(root);

const hits = [];
for (const file of files) {
  readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (line.includes('%')) hits.push(`${relative(process.cwd(), file)}:${i + 1}: ${line.trim()}`);
    });
}

if (hits.length) {
  console.error('Bare "%" found in src/ui (show "k of N runs" instead):\n' + hits.join('\n'));
  process.exit(1);
}
console.log(`lint-percent: ${files.length} files in src/ui, no "%" found.`);
