// Screenshots of the built app with live data: node scripts/shots.mjs [baseUrl] [outDir]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:4174';
const out = process.argv[3] ?? 'docs';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const shots = [
  { name: 'desktop', url: '/?name=Bergen&mm=5', viewport: { width: 1360, height: 900 }, full: false },
  { name: 'desktop-full', url: '/?name=Bergen&mm=5', viewport: { width: 1360, height: 900 }, full: true },
  { name: 'phone', url: '/?name=Bergen&mm=5', viewport: { width: 390, height: 844 }, full: true, mobile: true },
  { name: 'ranchi', url: '/', viewport: { width: 1360, height: 900 }, full: false },
];
for (const s of shots) {
  const ctx = await browser.newContext({ viewport: s.viewport, deviceScaleFactor: s.mobile ? 2 : 1, isMobile: !!s.mobile, hasTouch: !!s.mobile });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${s.name}] page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && console.log(`[${s.name}] console: ${m.text()}`));
  await page.goto(base + s.url);
  await page.getByTestId('verdict-count').filter({ hasText: /runs|could not/ }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `${out}/${s.name}.png`, fullPage: s.full });
  console.log(s.name, await page.getByTestId('verdict-count').innerText(), '|', await page.getByTestId('verdict-event').innerText());
  await ctx.close();
}
await browser.close();
