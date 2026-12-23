// Bilen ska alltid synas helt under sidhuvudet: längs alla vägar, i alla storlekar.
import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 768, height: 1024 },
  { width: 1024, height: 680 },
  { width: 1366, height: 625 },
  { width: 1920, height: 950 },
];

for (const viewport of VIEWPORTS) {
  test.describe(`${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport });

    test('bilen är i bild längs alla vägar', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(/ready/);
      const outside = await page.evaluate(async () => {
        const map = JSON.parse(document.querySelector('script[type=importmap]').textContent);
        const load = (name) =>
          import(new URL(map.imports[`./js/${name}.js`], document.baseURI).href);
        const { state } = await load('state');
        const { routes } = await load('routes');
        const { jumpCameraToCar } = await load('driving');
        const car = document.querySelector('#car');
        const header = 66;
        const found = [];
        for (const route of ['ring', 'B', 'T', 'F', 'K']) {
          const length = routes[route].length;
          for (let s = route === 'ring' ? length : 0; s <= length; s += 40) {
            Object.assign(state, { route, s, targetS: s, poseRoute: route, poseS: s });
            jumpCameraToCar();
            const r = car.getBoundingClientRect();
            if (r.top < header || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth)
              found.push(`${route} ${s}`);
          }
        }
        return found;
      });
      expect(outside).toEqual([]);
    });

    test('bilen är i bild vid snabb scroll', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(/ready/);
      await page.evaluate(() => {
        const car = document.querySelector('#car');
        window.carOutside = 0;
        (function check() {
          const r = car.getBoundingClientRect();
          const over = Math.max(66 - r.top, r.bottom - innerHeight, -r.left, r.right - innerWidth);
          window.carOutside = Math.max(window.carOutside, Math.round(over));
          requestAnimationFrame(check);
        })();
      });
      await page.mouse.move(viewport.width / 2, viewport.height / 2);
      for (let i = 0; i < 60; i++) {
        await page.mouse.wheel(0, 400);
        await page.waitForTimeout(100);
      }
      expect(await page.evaluate(() => window.carOutside)).toBe(0);
    });
  });
}
