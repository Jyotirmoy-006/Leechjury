import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './fixtures';

// Fixture: ECMWF run j has 2j mm over Sat 2–6 pm. The jury's own pick at each amount is that window.
//   10 mm: 46 of 51 runs -> 11 jars -> storm      40 mm: j >= 20 -> 31 runs -> 7 jars -> distant
//   75 mm: j >= 37.5 -> 13 runs -> 3 jars -> calm

// Storm tests wait through a whole replay (about 8 s), so give them room.
test.describe.configure({ timeout: 60_000 });

const count = (p: Page) => p.getByTestId('verdict-count');
const atmos = (p: Page) => p.getByTestId('atmosphere');
const storms = async (p: Page) => Number(await atmos(p).getAttribute('data-storms'));

async function open(page: Page, query: string) {
  await page.goto('/' + query);
  await expect(count(page)).toHaveText(/of \d+ runs/);
}

/** Wait for the opening climb to finish, so a later Ring can be told apart from it. */
async function settle(page: Page, jars: number) {
  await expect(page.locator('[data-jar][data-climbed="true"]')).toHaveCount(jars, { timeout: 15_000 });
  await page.waitForTimeout(3000);
}

const display = (page: Page, sel: string) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).display);

test.describe('night and day', () => {
  test('opens in the night theme, with effects on', async ({ page }) => {
    await mockApi(page);
    await open(page, '?mm=10');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
    await expect(page.locator('html')).toHaveAttribute('data-fx', 'on');
    expect(await display(page, '.fog-a')).toBe('block');
    expect(await display(page, '.vignette')).toBe('block');
    expect(await display(page, '.web-left')).toBe('block');
    expect(await display(page, '.spider')).toBe('block');
    expect(await display(page, '.ghost')).toBe('block');
  });

  test('Daylight hides every effect and the effects button, and the choice survives a reload', async ({ page }) => {
    await mockApi(page);
    await open(page, '?mm=10');
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
    await expect(page.getByTestId('fx-toggle')).toBeHidden();
    for (const sel of ['.fog-a', '.vignette', '.web-left', '.spider', '.ghost', '.flash']) expect(await display(page, sel)).toBe('none');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  });

  test('Effects off hides the layers and stops the storm, and the choice survives a reload', async ({ page }) => {
    await mockApi(page);
    await open(page, '?mm=10');
    await settle(page, 11);
    await page.getByTestId('fx-toggle').click();
    await expect(page.getByTestId('fx-toggle')).toHaveText('Effects off');
    expect(await display(page, '.fog-a')).toBe('none');
    await page.getByTestId('ring').click();
    await expect(page.locator('[data-jar][data-climbed="true"]')).toHaveCount(11, { timeout: 20_000 });
    await page.waitForTimeout(1500);
    expect(await storms(page)).toBe(0);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-fx', 'off');
  });

  test('the layers are decoration: hidden from assistive tech and never catch a tap', async ({ page }) => {
    await mockApi(page);
    await open(page, '?mm=10');
    await expect(atmos(page)).toHaveAttribute('aria-hidden', 'true');
    const bad = await page.evaluate(() =>
      [...document.querySelectorAll('.atmos > *')].filter((e) => getComputedStyle(e).pointerEvents !== 'none').map((e) => e.className),
    );
    expect(bad).toEqual([]);
  });

  test('leeches have three pairs of eyes, and the rising caption only shows at night', async ({ page }) => {
    await mockApi(page);
    await open(page, '?mm=10');
    await expect(page.locator('.leech-eye')).toHaveCount(12 * 6);
    expect(await display(page, '.rise-caption')).toBe('block');
    await page.getByTestId('theme-toggle').click();
    expect(await display(page, '.rise-caption')).toBe('none');
  });

  test('both themes keep readable contrast', async ({ page }) => {
    await mockApi(page);
    await open(page, '?mm=10');
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const ratio = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    for (const theme of ['night', 'day']) {
      if ((await page.locator('html').getAttribute('data-theme')) !== theme) await page.getByTestId('theme-toggle').click();
      const v = await page.evaluate(() => {
        const s = getComputedStyle(document.documentElement);
        return Object.fromEntries(['--ink', '--paper', '--ink-soft', '--rust', '--ring-fg', '--ring-bg', '--on-ink'].map((k) => [k, s.getPropertyValue(k).trim()]));
      });
      expect(ratio(v['--ink'], v['--paper']), `${theme} ink on paper`).toBeGreaterThanOrEqual(7);
      expect(ratio(v['--ink-soft'], v['--paper']), `${theme} soft ink on paper`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v['--rust'], v['--paper']), `${theme} accent on paper`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v['--ring-fg'], v['--ring-bg']), `${theme} button text`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v['--on-ink'], v['--ink']), `${theme} selected tab text`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('the epitaph is there and the page still has no percent sign', async ({ page }) => {
    await mockApi(page);
    await open(page, '?mm=10');
    await expect(page.getByRole('heading', { name: 'Here lay the Tempest Prognosticator' })).toBeVisible();
    expect(await page.locator('body').innerText()).not.toContain('%');
  });
});

test.describe('the storm', () => {
  test('a dramatic verdict, asked for by a tap, brings a bolt, bats and one storm', async ({ page }) => {
    await mockApi(page);
    await open(page, '?mm=10');
    await settle(page, 11);
    expect(await storms(page)).toBe(0); // the opening climb is not a request
    await page.getByTestId('ring').click();
    await expect.poll(() => storms(page), { timeout: 25_000 }).toBe(1);
    await expect(atmos(page)).toHaveAttribute('data-last-storm', 'storm');
    expect((await page.locator('.bolt-core').getAttribute('d'))!.startsWith('M')).toBe(true);
    await expect(page.locator('.bat')).toHaveCount(3);
  });

  test('a middling verdict only flickers the sky: no bolt, no bats', async ({ page }) => {
    await mockApi(page);
    await open(page, '?mm=40');
    await settle(page, 7);
    await page.getByTestId('ring').click();
    await expect.poll(() => storms(page), { timeout: 25_000 }).toBe(1);
    await expect(atmos(page)).toHaveAttribute('data-last-storm', 'distant');
    await expect(page.locator('.bat')).toHaveCount(0);
  });

  test('a quiet verdict plays nothing', async ({ page }) => {
    await mockApi(page);
    await open(page, '?mm=75');
    await settle(page, 3);
    await page.getByTestId('ring').click();
    await expect(page.locator('[data-jar][data-climbed="true"]')).toHaveCount(3, { timeout: 15_000 });
    await page.waitForTimeout(2500);
    expect(await storms(page)).toBe(0);
  });

  test('a stale forecast never gets a storm', async ({ page }) => {
    await mockApi(page, { runAgeHours: 30 });
    await open(page, '?mm=10');
    await settle(page, 11);
    await page.getByTestId('ring').click();
    await expect(page.locator('[data-jar][data-climbed="true"]')).toHaveCount(11, { timeout: 20_000 });
    await page.waitForTimeout(2000);
    expect(await storms(page)).toBe(0);
  });

  test('the flash on screen is as dim and as short as the schedule promises', async ({ page }) => {
    await mockApi(page);
    await open(page, '?mm=10');
    await settle(page, 11);
    await page.getByTestId('ring').click();
    await expect.poll(() => storms(page), { timeout: 25_000 }).toBe(1);
    const flash = await page.evaluate(() => {
      const el = document.querySelector('.flash')!;
      const anim = el.getAnimations()[0];
      const frames = (anim.effect as KeyframeEffect).getKeyframes();
      return { opacities: frames.map((f) => Number(f.opacity)), ms: Number((anim.effect as KeyframeEffect).getTiming().duration) };
    });
    expect(Math.max(...flash.opacities)).toBeLessThanOrEqual(0.26);
    const rises = flash.opacities.filter((o, i) => i > 0 && flash.opacities[i - 1] <= 0.1 && o > 0.1).length;
    expect(rises).toBeLessThanOrEqual(2);
    expect(flash.ms).toBeGreaterThanOrEqual(1000);
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('no drifting, no flicker, no ghost, no caption and no storm', async ({ page }) => {
    await mockApi(page);
    await open(page, '?mm=10');
    for (const sel of ['.fog-a', '.vignette', '.spider']) {
      expect(await page.locator(sel).first().evaluate((e) => getComputedStyle(e).animationName), sel).toBe('none');
    }
    expect(await display(page, '.ghost')).toBe('none');
    expect(await display(page, '.rise-caption')).toBe('none');
    await expect(page.locator('[data-jar][data-climbed="true"]')).toHaveCount(11, { timeout: 15_000 });
    await page.getByTestId('ring').click();
    await page.waitForTimeout(3000);
    expect(await storms(page)).toBe(0);
  });
});
