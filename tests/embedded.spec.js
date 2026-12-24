// Sajten visas ibland inbäddad i en ram från en annan adress (t.ex. som artifact).
// Där är IntersectionObserverns rootBounds null – korten ska ändå tändas.
import { test, expect } from '@playwright/test';

for (const [name, width, height] of [
  ['liggande', 844, 340],
  ['stor liggande', 932, 380],
  ['stående', 390, 750],
]) {
  test(`kontaktkortet syns i en ram på ${name} mobil`, async ({ page, baseURL }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize({ width, height });
    // samma dator men annat värdnamn = annan webbplats för webbläsaren
    const outer = new URL('/robots.txt', baseURL);
    outer.hostname = '127.0.0.1';
    await page.goto(outer.href);
    await page.setContent(
      `<body style="margin:0"><iframe src="${baseURL}/kontakt/" style="border:0;display:block;width:100vw;height:100vh"></iframe>`,
    );
    const card = page.frameLocator('iframe').locator('#c-kontakt');
    await expect(card).toHaveClass(/lit/);
    await expect(card).toHaveCSS('opacity', '1');
    await expect.poll(async () => (await card.boundingBox()).y).toBeGreaterThanOrEqual(66);
    expect(errors).toEqual([]);
  });
}
