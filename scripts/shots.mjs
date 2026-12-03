// Screenshots of the built app with live data: node scripts/shots.mjs [baseUrl] [outDir]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:4174';
const out = process.argv[3] ?? 'docs';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const shots = [
  { name: 'desktop', url: '/', viewport: { width: 1360, height: 900 } },
  { name: 'phone', url: '/', viewport: { width: 390, height: 844 }, mobile: true },
  { name: 'phone-when', url: '/', viewport: { width: 390, height: 844 }, mobile: true, scrollTo: '[data-testid=timeline]' },
];
for (const s of shots) {
  const ctx = await browser.newContext({ viewport: s.viewport, deviceScaleFactor: 2, isMobile: !!s.mobile, hasTouch: !!s.mobile });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${s.name}] page error: ${e.message}`));
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && console.log(`[${s.name}] console ${m.type()}: ${m.text()}`));
  await page.goto(base + s.url);
  await page.getByTestId('verdict-count').filter({ hasText: /runs|could not/ }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(7000);
  if (s.scrollTo) {
    await page.locator(s.scrollTo).scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
  }
  await page.screenshot({ path: `${out}/${s.name}.png` });
  const ring = await page.getByTestId('ring').boundingBox();
  console.log(s.name, '|', await page.getByTestId('verdict-count').innerText(), '|', await page.getByTestId('verdict-event').innerText(), '| ring bottom', Math.round(ring.y + ring.height), 'of', s.viewport.height);
  await ctx.close();
}
await browser.close();
