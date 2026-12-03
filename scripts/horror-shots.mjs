// Captures the horror effects with live data: node scripts/horror-shots.mjs [baseUrl] [outDir]
// Frames of the storm are frozen at their brightest moment so the screenshot shows the peak.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:4174';
const out = (process.argv[3] ?? 'docs') + '/';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });

async function open(viewport, mobile, query) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log('console error:', m.text()));
  await page.goto(base + query);
  await page.getByTestId('verdict-count').filter({ hasText: /runs/ }).waitFor({ timeout: 20000 });
  return { ctx, page };
}

// 1. The rising intro, caught partway.
{
  const { ctx, page } = await open({ width: 1360, height: 900 }, false, '/?name=Bergen&mm=1');
  await page.waitForTimeout(300);
  await page.screenshot({ path: out + 'fx-rising.png' });
  await page.waitForTimeout(9000);
  await page.screenshot({ path: out + 'fx-night.png' });
  console.log('night:', await page.getByTestId('verdict-count').innerText());
  await ctx.close();
}

// 2. A storm, frozen at its brightest.
{
  const { ctx, page } = await open({ width: 1360, height: 900 }, false, '/?name=Bergen&mm=1');
  await page.waitForTimeout(8000);
  await page.getByTestId('ring').click();
  await page.waitForFunction(() => Number(document.querySelector('[data-testid=atmosphere]').dataset.storms) >= 1, null, { timeout: 30000, polling: 'raf' });
  const level = await page.evaluate(() => document.querySelector('[data-testid=atmosphere]').dataset.lastStorm);
  await page.evaluate(() => {
    for (const a of document.getAnimations()) {
      const el = a.effect?.target;
      const cls = String(el?.getAttribute?.('class') ?? '');
      if (/flash|bolt|bat\b/.test(cls) || el?.closest?.('.bats')) {
        a.pause();
        a.currentTime = /bat/.test(cls) || el?.closest?.('.bats') ? 1300 : 58;
      }
    }
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: out + 'fx-storm.png' });
  console.log('storm level:', level, '| jars climbed:', await page.locator('[data-jar][data-climbed="true"]').count());
  await ctx.close();
}

// 3. Daylight, and the phone.
{
  const { ctx, page } = await open({ width: 1360, height: 900 }, false, '/?name=Bergen&mm=1');
  await page.getByTestId('theme-toggle').click();
  await page.waitForTimeout(7000);
  await page.screenshot({ path: out + 'fx-day.png' });
  await ctx.close();
}
{
  const { ctx, page } = await open({ width: 390, height: 844 }, true, '/?name=Bergen&mm=1');
  await page.waitForTimeout(8000);
  await page.screenshot({ path: out + 'fx-phone.png' });
  await ctx.close();
}
await browser.close();
console.log('done');
