// Stående mobil: kontaktkortet, ett litet kort per person och sedan kontoret.
import { test, expect } from '@playwright/test';

for (const width of [320, 360, 390, 430]) {
  test(`personkorten ryms bredvid varandra på ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/kontakt/');
    await expect(page.locator('#c-kontakt')).toHaveClass(/lit/);
    await expect(page.locator('.kpeople')).toBeHidden();

    const contact = await page.locator('#c-kontakt').boundingBox();
    const cards = page.locator('.pcard');
    await expect(cards).toHaveCount(3);
    let right = 0;
    for (const card of await cards.all()) {
      const box = await card.boundingBox();
      expect(box.x).toBeGreaterThan(right);
      expect(box.y).toBeGreaterThan(contact.y + contact.height);
      right = box.x + box.width;
      const phone = await card.locator('a').boundingBox();
      expect(phone.x + phone.width).toBeLessThanOrEqual(right);
    }
    expect(right).toBeLessThanOrEqual(width);
  });
}
