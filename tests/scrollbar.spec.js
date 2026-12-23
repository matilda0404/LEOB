// Scrollbaren följer bilen och går att dra i.
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1366, height: 700 } });

const thumbBox = (page) => page.locator('#scrollbar > div').boundingBox();
const status = (page) => page.locator('#stopStatus');

test('scrollbaren syns, följer bilen och går att dra i', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#scrollbar')).toBeVisible();
  const start = await thumbBox(page);
  expect(start.width).toBe(16);
  expect(start.y).toBe(0);

  // dra ned: bilen kör till Om
  const x = start.x + 8;
  await page.mouse.move(x, start.y + 20);
  await page.mouse.down();
  await page.mouse.move(x, start.y + 200, { steps: 5 });
  await page.mouse.up();
  await expect(status(page)).toHaveText('Du är vid: Om LEOB', { timeout: 15_000 });

  // hjulet flyttar handtaget
  await page.waitForTimeout(2500);
  const before = (await thumbBox(page)).y;
  await page.mouse.move(600, 400);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 160);
  await expect.poll(async () => (await thumbBox(page)).y).toBeGreaterThan(before);

  // dra högst upp: tillbaka till Hem
  const now = await thumbBox(page);
  await page.mouse.move(x, now.y + 20);
  await page.mouse.down();
  await page.mouse.move(x, 0, { steps: 5 });
  await page.mouse.up();
  await expect(status(page)).toHaveText('Du är vid: Hem', { timeout: 15_000 });
  await expect.poll(async () => (await thumbBox(page)).y, { timeout: 10_000 }).toBe(0);
});
