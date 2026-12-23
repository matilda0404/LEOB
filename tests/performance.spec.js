// Skydd mot att sidan blir trög igen: kartan är tung och får bara ritas om när något ändrats.
import { test, expect } from '@playwright/test';

test('kartan ritas inte om när storleken är oförändrad', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body')).toHaveClass(/ready/);
  await page.waitForTimeout(800); // startens egna layoutsteg
  const kept = await page.evaluate(async () => {
    const mark = document.querySelector('#lights');
    window.dispatchEvent(new Event('resize'));
    await new Promise((resolve) => setTimeout(resolve, 500));
    return mark.isConnected;
  });
  expect(kept).toBe(true);
});

test('kartan ritas om när fönstret ändrar storlek', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('body')).toHaveClass(/ready/);
  await page.waitForTimeout(800);
  await page.evaluate(() => (window.mark = document.querySelector('#lights')));
  await page.setViewportSize({ width: 1300, height: 900 });
  await expect.poll(() => page.evaluate(() => window.mark.isConnected)).toBe(false);
});

test('vägkartan hålls lätt och inga typsnitt hämtas utifrån', async ({ page }) => {
  const external = [];
  page.on('request', (r) => {
    if (/googleapis|gstatic/.test(r.url())) external.push(r.url());
  });
  await page.goto('/');
  await expect(page.locator('body')).toHaveClass(/ready/);
  const size = await page.evaluate(() => document.querySelector('#roadSvg').innerHTML.length);
  expect(size).toBeLessThan(1_500_000);
  // en mask över hela världen gör scrollen hackig i Firefox (se js/lights.js)
  await expect(page.locator('#roadSvg mask')).toHaveCount(0);
  expect(external).toEqual([]);
});

test('helskärmskartan visar kartbilden när den öppnas', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#mmImg')).toHaveAttribute('src', /^blob:/);
  await page.locator('#minimap').click();
  await expect
    .poll(() => page.evaluate(() => document.querySelector('#fmImg').naturalWidth))
    .toBeGreaterThan(0);
});
