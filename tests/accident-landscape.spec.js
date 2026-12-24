// Liggande mobil: hela olyckskortet ska synas under menyn, fritt från minikartan, bilen och bubblan.
import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { width: 568, height: 320 },
  { width: 667, height: 375 },
  { width: 844, height: 390 },
  { width: 896, height: 414 },
  { width: 734, height: 283 }, // iPhone i Safari med adressfält och flikrad
  { width: 667, height: 300 },
  { width: 932, height: 430 },
];

for (const viewport of VIEWPORTS) {
  test.describe(`${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport });

    test('olyckskortet syns helt', async ({ page }) => {
      test.setTimeout(60_000); // scenens dialog tar knappt 20 s
      await page.goto('/tjanster/');
      await expect(page.locator('#c-akut')).toHaveClass(/lit/);
      const box = (selector) => page.locator(selector).boundingBox();
      await expect.poll(async () => (await box('#c-akut')).y).toBeGreaterThanOrEqual(66);
      const card = await box('#c-akut');
      const map = await box('#minimap');
      const car = await box('#car');
      expect(card.x).toBeGreaterThanOrEqual(0);
      expect(card.x + card.width).toBeLessThanOrEqual(map.x);
      expect(card.y + card.height).toBeLessThanOrEqual(car.y);

      // knappen täcker ingen av textens rader
      const covered = await page.evaluate(() => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector('#c-akut p'));
        const b = document.querySelector('#c-akut .btn').getBoundingClientRect();
        return [...range.getClientRects()].some((r) => r.right > b.left && r.bottom > b.top + 1);
      });
      expect(covered).toBe(false);

      // sista (största) pratbubblan täcker varken kortet eller minikartan
      await expect(page.locator('#bubBtn')).toBeVisible({ timeout: 40_000 });
      const bubble = await box('#bubP');
      expect(bubble.x).toBeGreaterThanOrEqual(card.x + card.width);
      expect(bubble.x + bubble.width).toBeLessThanOrEqual(map.x);
      expect(car.y + car.height).toBeLessThanOrEqual(viewport.height);
    });
  });
}
