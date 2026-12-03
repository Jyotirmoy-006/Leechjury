// Close-up captures of the apparatus mid-climb and at rest: node scripts/closeups.mjs [baseUrl] [outDir]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:4174';
const out = (process.argv[3] ?? 'docs') + '/';
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome' });
let p = await b.newPage({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
await p.goto(base + '/?name=Bergen&mm=5');
await p.getByTestId('verdict-count').filter({ hasText: /runs/ }).waitFor();
await p.waitForTimeout(1700);
await p.locator('.apparatus').screenshot({ path: out + 'close-mid.png' });
await p.waitForTimeout(6000);
await p.locator('.apparatus').screenshot({ path: out + 'close-end.png' });
await p.screenshot({ path: out + 'desk2.png' });
p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto(base + '/?name=Bergen&mm=5');
await p.getByTestId('verdict-count').filter({ hasText: /runs/ }).waitFor();
await p.waitForTimeout(7000);
await p.screenshot({ path: out + 'phone2.png' });
await b.close();
console.log('done');
