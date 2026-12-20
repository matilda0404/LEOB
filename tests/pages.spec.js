// De fyra sidorna (Hem, Tjänster, Fordon, Kontakt): egen adress, titel och startstopp,
// adressbyte vid menyklick och fungerande bakåt-/framåtknapp.
import { test, expect } from '@playwright/test';

const PAGES = [
  { path: '/', menu: 'Hem', title: /^LEOB AB – Linräckesspecialisten/, stop: 'Hem' },
  { path: '/tjanster/', menu: 'Tjänster', title: /^Tjänster/, stop: 'Olycka' },
  { path: '/fordon/', menu: 'Fordon', title: /^Fordon/, stop: 'Fordon' },
  { path: '/kontakt/', menu: 'Kontakt', title: /^Kontakta oss/, stop: 'Kontakt' },
];

const activeMenu = (page) => page.locator('header.top nav a[aria-current]');
const status = (page) => page.locator('#stopStatus');

test.use({ viewport: { width: 1440, height: 900 } });

for (const p of PAGES) {
  test(`${p.path} startar vid sitt eget stopp`, async ({ page }) => {
    const failed = [];
    page.on('response', (res) => res.status() >= 400 && failed.push(res.url()));
    await page.goto(p.path);
    await expect(page).toHaveTitle(p.title);
    await expect(activeMenu(page)).toHaveText(p.menu);
    await expect(status(page)).toHaveText(`Du är vid: ${p.stop}`);
    expect(failed).toEqual([]);
  });
}

test('gammal länk med #fordon leder till fordonssidan', async ({ page }) => {
  await page.goto('/#fordon');
  await expect(page).toHaveURL(/\/fordon\/$/);
  await expect(status(page)).toHaveText('Du är vid: Fordon');
});

test('menyn byter adress och bakåtknappen går tillbaka', async ({ page }) => {
  await page.goto('/');
  await expect(status(page)).toHaveText('Du är vid: Hem');
  await page.locator('header.top nav a', { hasText: 'Fordon' }).click();
  await expect(page).toHaveURL(/\/fordon\/$/);
  await expect(status(page)).toHaveText('Du är vid: Fordon', { timeout: 15_000 });
  await page.locator('header.top nav a', { hasText: 'Kontakt' }).click();
  await expect(page).toHaveURL(/\/kontakt\/$/);
  await expect(page).toHaveTitle(/^Kontakta oss/);
  await page.goBack();
  await expect(page).toHaveURL(/\/fordon\/$/);
  await expect(page).toHaveTitle(/^Fordon/);
  await expect(status(page)).toHaveText('Du är vid: Fordon', { timeout: 15_000 });
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(activeMenu(page)).toHaveText('Hem');
});
