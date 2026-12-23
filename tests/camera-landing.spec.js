// Kameran ska stå rätt när bilen stannar efter en körning till Fordon – inte glida in i efterhand.
import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];
// [väg bilen startar på (vid slutet), skylt som väljs]
const TRIPS = [
  ['B', 'R2F'],
  ['T', 'J4F'],
];

for (const viewport of VIEWPORTS) {
  for (const [from, sign] of TRIPS) {
    test(`${viewport.width} px: ${from} → ${sign} landar utan glidning`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(/ready/);
      const glide = await page.evaluate(
        async ([route, key]) => {
          const map = JSON.parse(document.querySelector('script[type=importmap]').textContent);
          const load = (name) =>
            import(new URL(map.imports[`./js/${name}.js`], document.baseURI).href);
          const { state } = await load('state');
          const { routes } = await load('routes');
          const { jumpCameraToCar, choose } = await load('driving');
          const s = routes[route].length;
          Object.assign(state, { route, s, targetS: s, poseRoute: route, poseS: s });
          jumpCameraToCar();
          choose(key);
          while (state.mode !== 'scroll') await new Promise(requestAnimationFrame);
          const { x, y } = state.cam;
          await new Promise((resolve) => setTimeout(resolve, 1500));
          return Math.hypot(state.cam.x - x, state.cam.y - y) * state.zoom;
        },
        [from, sign],
      );
      expect(glide).toBeLessThan(10);
    });
  }
}
