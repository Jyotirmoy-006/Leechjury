import { expect, test, type Page } from '@playwright/test';
import { FRI_10AM, mockApi, resetVibrations, SAT_2PM, vibrations } from './fixtures';

// Fixture: ECMWF run j has j x 0.5 mm per hour on Sat 2–6 pm, so its window total is 2j mm.
// At 10 mm, runs j = 5..50 count: 46 of 51, which fills round(12 x 46 / 51) = 11 jars.
// GEFS run j has j x 0.25 mm per hour: total j mm, so 21 of 31 runs reach 10 mm (8 jars).

const count = (p: Page) => p.getByTestId('verdict-count');
const event = (p: Page) => p.getByTestId('verdict-event');
const climbed = (p: Page) => p.locator('[data-jar][data-climbed="true"]');

// Most tests pin the amount to 10 mm. At 10 mm the jury's own pick is exactly Sat 2–6 pm:
// any window that misses one of those hours loses runs.
async function open(page: Page, query = '?mm=10') {
  await page.goto('/' + query);
  await expect(count(page)).toHaveText(/of \d+ runs|No runs/);
}

async function setThresholdIndex(page: Page, idx: number) {
  const slider = page.locator('input[type=range]');
  const current = Number(await slider.inputValue());
  await slider.focus();
  const key = idx > current ? 'ArrowRight' : 'ArrowLeft';
  for (let i = 0; i < Math.abs(idx - current); i++) await page.keyboard.press(key);
}

async function dragHours(page: Page, from: number, to: number) {
  const a = page.locator(`[data-testid=timeline] [data-i="${from}"]`);
  const b = page.locator(`[data-testid=timeline] [data-i="${to}"]`);
  await a.scrollIntoViewIfNeeded();
  const ba = (await a.boundingBox())!;
  const bb = (await b.boundingBox())!;
  await page.mouse.move(ba.x + ba.width / 2, ba.y + ba.height / 2);
  await page.mouse.down();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 4 });
  await page.mouse.up();
}

test.describe('verdict', () => {
  test('counts runs for the default Saturday window and names model and run time', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await expect(count(page)).toHaveText('46 of 51 runs');
    await expect(event(page)).toContainText('10 mm');
    await expect(event(page)).toContainText('Sat 5 Dec, 2 pm to 6 pm');
    await expect(page.getByTestId('provenance')).toContainText('ECMWF');
    await expect(page.getByTestId('provenance')).toContainText('3 Dec 04:00 UTC');
    await expect(page.getByTestId('stale-banner')).toBeHidden();
    await expect(page.getByTestId('shortfall')).toBeHidden();
  });

  test('fills the right number of jars and strikes once per jar', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await expect(climbed(page)).toHaveCount(11, { timeout: 15_000 });
    // Before any tap the browser blocks vibration, so the opening climb is silent.
    await page.waitForTimeout(4000);
    expect(await vibrations(page)).toBe(0);
    await page.getByTestId('ring').click();
    // Ring replays the climb: every leech drops first, then 11 climb again.
    await expect(climbed(page)).toHaveCount(0);
    await expect(climbed(page)).toHaveCount(11, { timeout: 15_000 });
    await expect.poll(() => vibrations(page), { timeout: 15_000 }).toBe(11);
    await page.waitForTimeout(1500);
    expect(await vibrations(page)).toBe(11);
  });

  test('raising the threshold lowers the count and lets leeches fall', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await setThresholdIndex(page, 8); // 25 mm: j >= 12.5, so 38 of 51
    await expect(count(page)).toHaveText('38 of 51 runs');
    await expect(climbed(page)).toHaveCount(9, { timeout: 15_000 }); // round(12 x 38 / 51) = 9
  });

  test('shows inches when asked', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await page.getByTestId('unit-toggle').click();
    await expect(event(page)).toContainText('0.39 in');
  });

  test('switching to GEFS fetches 31 runs', async ({ page }) => {
    const calls = await mockApi(page);
    await open(page);
    await page.getByRole('radio', { name: /NOAA/ }).click();
    await expect(count(page)).toHaveText('21 of 31 runs');
    await expect(page.getByTestId('provenance')).toContainText('NOAA GEFS');
    expect(calls.ensemble.at(-1)!.searchParams.get('models')).toBe('gfs025');
  });
});

test.describe('window selection', () => {
  test('dragging picks a new window and recounts', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await dragHours(page, FRI_10AM, FRI_10AM + 1);
    await expect(event(page)).toContainText('Fri 4 Dec, 10 am to noon');
    await expect(count(page)).toHaveText('0 of 51 runs');
    await setThresholdIndex(page, 3); // 2 mm: the 26 even-numbered runs
    await expect(count(page)).toHaveText('26 of 51 runs');
  });

  test('arrow keys shift the window by an hour', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await page.getByTestId('timeline').focus();
    await page.keyboard.press('ArrowRight');
    await expect(event(page)).toContainText('Sat 5 Dec, 3 pm to 7 pm');
    await expect(count(page)).toHaveText('44 of 51 runs'); // 3 wet hours: 1.5j >= 10, j >= 7
  });

  test('hours that have already passed cannot be chosen', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await dragHours(page, 11, 2); // drag backwards from Thu 10 am into the morning
    await expect(event(page)).toContainText('Thu 3 Dec, 10 am to 11 am');
  });
});

test.describe('honesty rules', () => {
  test('a stale run shows a banner and keeps the bell silent', async ({ page }) => {
    await mockApi(page, { runAgeHours: 30 });
    await open(page);
    await expect(page.getByTestId('stale-banner')).toBeVisible();
    await expect(page.getByTestId('stale-banner')).toContainText('30.0 h old');
    await resetVibrations(page);
    await page.getByTestId('ring').click();
    await expect(climbed(page)).toHaveCount(11, { timeout: 15_000 });
    await page.waitForTimeout(1500);
    expect(await vibrations(page)).toBe(0);
  });

  test('an unknown run time counts as stale', async ({ page }) => {
    await mockApi(page, { runAgeHours: null });
    await open(page);
    await expect(page.getByTestId('stale-banner')).toContainText('unknown');
  });

  test('missing runs show the actual N and the expected count', async ({ page }) => {
    await mockApi(page, { dropMembers: 5 });
    await open(page);
    await expect(count(page)).toHaveText('41 of 46 runs');
    await expect(page.getByTestId('shortfall')).toContainText('46 of the 51');
  });

  test('a run with a missing hour in the window is left out of N', async ({ page }) => {
    await mockApi(page, { nullAt: { run: 1, hour: SAT_2PM + 1 } });
    await open(page);
    await expect(count(page)).toHaveText('46 of 50 runs');
  });

  test('no percent sign appears anywhere and attribution sits by the place', async ({ page }) => {
    await mockApi(page);
    await open(page);
    expect(await page.locator('body').innerText()).not.toContain('%');
    const where = page.getByTestId('place-name').locator('..');
    await expect(where.getByRole('link', { name: 'Weather data by Open-Meteo.com' })).toHaveAttribute('href', 'https://open-meteo.com/');
  });

  test('muting keeps the bell and the phone silent', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await page.getByTestId('mute-toggle').click();
    await expect(page.getByTestId('mute-toggle')).toHaveText('Sound off');
    await resetVibrations(page);
    await page.getByTestId('ring').click();
    await page.waitForTimeout(2500);
    expect(await vibrations(page)).toBe(0);
  });
});

test.describe('places and failures', () => {
  test('searching for a place loads its forecast', async ({ page }) => {
    const calls = await mockApi(page);
    await open(page);
    await page.getByRole('searchbox').fill('Testville');
    await page.getByRole('searchbox').press('Enter');
    await page.getByRole('button', { name: /Testville/ }).click();
    await expect(page.getByTestId('place-name')).toContainText('Testville');
    await expect.poll(() => calls.ensemble.at(-1)?.searchParams.get('latitude')).toBe('10.0000');
  });

  test('URL parameters choose the place and rain amount', async ({ page }) => {
    await mockApi(page);
    await open(page, '?name=Bergen&mm=25');
    // At 25 mm the jury's pick is still Sat 2–6 pm (j >= 12.5 needs all four wet hours).
    await expect(page.getByTestId('place-name')).toContainText('Bergen');
    await expect(count(page)).toHaveText('38 of 51 runs');
  });

  test('an API failure explains itself and offers a retry', async ({ page }) => {
    await mockApi(page, { fail: true });
    await page.goto('/');
    await expect(count(page)).toContainText('could not be reached');
    await expect(page.getByRole('button', { name: /try again/i })).toBeVisible();
  });

  test('a dry week says so and suggests a wetter place', async ({ page }) => {
    await mockApi(page, { dry: true });
    await open(page);
    await expect(count(page)).toHaveText('0 of 51 runs');
    await expect(page.getByTestId('dry-hint')).toBeVisible();
  });
});

test.describe('new controls', () => {
  test('dragging the line on the votes chart changes the rain amount', async ({ page }) => {
    await mockApi(page);
    await open(page);
    const chart = page.getByTestId('votes').locator('svg');
    await chart.scrollIntoViewIfNeeded();
    const box = (await chart.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 4, { steps: 5 });
    await page.mouse.up();
    const text = await event(page).innerText();
    const mm = Number(/at least ([\d.]+) mm/.exec(text)![1]);
    expect(mm).toBeGreaterThan(10);
    // Count must agree with the fixture: runs with 2j >= mm.
    const expected = Array.from({ length: 51 }, (_, j) => j).filter((j) => 2 * j + 1e-6 >= mm).length;
    await expect(count(page)).toHaveText(`${expected} of 51 runs`);
  });

  test('tapping a start hour and then an end hour picks the window', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await page.locator(`[data-testid=timeline] [data-i="${FRI_10AM}"]`).click();
    await page.locator(`[data-testid=timeline] [data-i="${FRI_10AM + 1}"]`).click();
    await expect(event(page)).toContainText('Fri 4 Dec, 10 am to noon');
  });

  test('the address bar keeps the window, so a shared link reopens it', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await dragHours(page, FRI_10AM, FRI_10AM + 1);
    await expect(page).toHaveURL(/from=\d+&h=2/);
    await page.reload();
    await expect(event(page)).toContainText('Fri 4 Dec, 10 am to noon');
  });
});

test.describe('first impression and review fixes', () => {
  test('with no settings the jury picks the wettest 4 hours at 1 mm and says so', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    // At 1 mm, run j needs only two wet Sat hours (2 x 0.5j >= 1 for j >= 1): 50 of 51 runs.
    // The earliest window holding two of them starts at noon.
    await expect(count(page)).toHaveText('50 of 51 runs');
    await expect(event(page)).toContainText('Sat 5 Dec, noon to 4 pm');
    await expect(page.getByTestId('place-name')).toContainText('Whitby');
    await expect(page.getByTestId('window-hint')).toBeVisible();
    await dragHours(page, FRI_10AM, FRI_10AM + 1);
    await expect(page.getByTestId('window-hint')).toBeHidden();
  });

  test('holding an arrow key rings once, after the keys settle', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await page.getByTestId('timeline').focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    // Sat 5–9 pm holds one wet hour: 0.5j >= 10 for j >= 20, so 31 runs and round(12 x 31 / 51) = 7 jars.
    await expect(count(page)).toHaveText('31 of 51 runs');
    await expect.poll(() => vibrations(page), { timeout: 15_000 }).toBe(7);
    await page.waitForTimeout(1500);
    expect(await vibrations(page)).toBe(7);
  });

  test('changing place keeps the hours you chose', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await dragHours(page, FRI_10AM, FRI_10AM + 1);
    await page.getByRole('button', { name: 'Bergen', exact: true }).click();
    await expect(page.getByTestId('place-name')).toContainText('Bergen');
    await expect(event(page)).toContainText('Fri 4 Dec, 10 am to noon');
  });

  test('an HTML error page becomes a readable message', async ({ page }) => {
    await mockApi(page, { failHtml: true });
    await page.goto('/');
    await expect(page.getByText('replied with an error page (HTTP 502)')).toBeVisible();
    expect(await page.locator('body').innerText()).not.toContain('Unexpected token');
  });

  test('arrow keys move between the two models', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await page.getByRole('radio', { name: /ECMWF/ }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('radio', { name: /NOAA/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: /NOAA/ })).toBeFocused();
    await expect(count(page)).toHaveText('21 of 31 runs');
  });
});

test.describe('touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('two taps on a phone pick the window', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await page.getByTestId('timeline').scrollIntoViewIfNeeded();
    for (const i of [FRI_10AM, FRI_10AM + 1]) {
      const b = (await page.locator(`[data-testid=timeline] [data-i="${i}"]`).boundingBox())!;
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    }
    await expect(event(page)).toContainText('Fri 4 Dec, 10 am to noon');
  });

  test('a pinned verdict follows you down the page and agrees with the main one', async ({ page }) => {
    await mockApi(page);
    await open(page);
    await expect(page.getByTestId('mini-verdict')).toBeHidden();
    await page.getByTestId('votes').scrollIntoViewIfNeeded();
    await expect(page.getByTestId('mini-verdict')).toBeVisible();
    await expect(page.getByTestId('mini-verdict')).toHaveText('46 of 51 runs');
    await expect(page.getByTestId('mini-verdict').locator('i.on')).toHaveCount(11);
  });
});

test.describe('layout', () => {
  test('phone width has no sideways scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(page);
    await open(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('every jar, label and leech is fully visible (no jar hides another)', async ({ page }) => {
    await mockApi(page);
    await open(page);
    const overlaps = await page.evaluate(() => {
      const leeches = [...document.querySelectorAll<SVGGraphicsElement>('[data-jar] .leech-hit')];
      let hidden = 0;
      for (const l of leeches) {
        const r = l.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (!top || !l.closest('[data-jar]')!.contains(top)) hidden++;
      }
      return { hidden, total: leeches.length };
    });
    expect(overlaps.total).toBe(12);
    expect(overlaps.hidden).toBe(0);
  });
});
