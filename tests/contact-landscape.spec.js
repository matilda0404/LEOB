// Liggande mobil: hela kontaktkortet ska synas under menyn, fritt från minikartan och bilen.
import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { width: 568, height: 320 },
  { width: 667, height: 375 },
  { width: 844, height: 390 },
  { width: 896, height: 414 },
  { width: 844, height: 320 }, // Safari med verktygsfält
  { width: 734, height: 283 }, // iPhone i Safari med adressfält och flikrad
  { width: 667, height: 300 },
  { width: 932, height: 430 }, // stora telefoner
  { width: 956, height: 370 },
];

for (const viewport of VIEWPORTS) {
  test.describe(`${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport });

    test('kontaktkortet syns helt', async ({ page }) => {
      await page.goto('/kontakt/');
      await expect(page.locator('#c-kontakt')).toHaveClass(/lit/);
      const box = (selector) => page.locator(selector).boundingBox();
      await expect.poll(async () => (await box('#c-kontakt')).y).toBeGreaterThanOrEqual(66);
      const card = await box('#c-kontakt');
      const map = await box('#minimap');
      const car = await box('#car');
      expect(card.x).toBeGreaterThanOrEqual(0);
      expect(card.x + card.width).toBeLessThanOrEqual(map.x);
      expect(card.y + card.height).toBeLessThanOrEqual(car.y);
    });
  });
}
