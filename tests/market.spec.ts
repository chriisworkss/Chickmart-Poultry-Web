import { expect, test } from './browser-fixture';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';

function screenshotPath(filename: string) {
  mkdirSync('docs/screenshots', { recursive: true });
  return 'docs/screenshots/' + filename;
}

test('customer demo shops, saves, checks out and tracks an order', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore demo' }).first().click();
  await page.getByRole('button', { name: 'Customer experience' }).click();
  await expect(page.getByRole('heading', { name: 'Marketplace', exact: true })).toBeVisible();
  await page
    .getByRole('searchbox', { name: 'Search products' })
    .or(page.getByRole('textbox', { name: 'Search products' }))
    .fill('brown');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Farm Fresh Brown Eggs' })).toBeVisible();
  await page.getByRole('button', { name: 'Save to wishlist: Farm Fresh Brown Eggs' }).click();
  await expect(
    page.getByRole('button', { name: 'Remove from wishlist: Farm Fresh Brown Eggs' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'Farm Fresh Brown Eggs', exact: true }).click();
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Added to your cart.' })).toBeVisible();
  await page.getByRole('link', { name: 'View cart' }).click();
  await page.getByRole('button', { name: 'Review demo order' }).click();
  await page.getByRole('button', { name: 'Place demo order' }).click();
  await expect(page.getByText('Demo order placed.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Order tracking' })).toBeVisible();
});

test('administrator portal shows D1 analytics and updates inventory', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore demo' }).first().click();
  await page.getByRole('button', { name: 'Administrator experience' }).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByText('Delivered revenue', { exact: true })).toBeVisible();
  if (process.env.CHICKMART_SCREENSHOTS) {
    const dismiss = page.getByRole('button', { name: 'Dismiss notification' });
    if (await dismiss.isVisible()) await dismiss.click();
    await page.screenshot({
      path: screenshotPath('admin.png'),
      fullPage: true,
      animations: 'disabled',
    });
  }
  await page.getByRole('link', { name: 'Inventory', exact: true }).click();
  await page.getByRole('button', { name: 'Adjust stock' }).click();
  await page.getByRole('combobox', { name: 'Product', exact: true }).selectOption('brown-eggs');
  await page.getByLabel('Stock change').fill('2');
  await page.getByLabel('Reason').fill('Fictional farm delivery');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Fictional farm delivery')).toBeVisible();
});

for (const width of [360, 390, 768, 1024, 1366, 1920]) {
  test('landing layout at ' + width + ' px and keyboard dialog navigation', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Shop by category' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Farm Fresh Brown Eggs' })).toBeVisible();
    const overflow = await page.evaluate(() =>
      Array.from(document.querySelectorAll('body *'))
        .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
        .slice(0, 12)
        .map((el) => [
          el.tagName,
          el.getAttribute('class'),
          Math.round(el.getBoundingClientRect().right),
        ]),
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      JSON.stringify(overflow),
    ).toBeLessThanOrEqual(width);
    const trigger = page.getByRole('button', { name: 'Explore demo' }).first();
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(trigger).toBeFocused();
    if (process.env.CHICKMART_SCREENSHOTS && [390, 1366].includes(width)) {
      const missing = await page.evaluate(async () => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        const images = Array.from(document.images);
        await Promise.all(
          images.map(async (img) => {
            img.loading = 'eager';
            await img.decode().catch(() => {});
          }),
        );
        return images.filter((img) => !img.naturalWidth).map((img) => img.getAttribute('src'));
      });
      expect(missing).toEqual([]);
      await page.screenshot({
        path: screenshotPath(width === 390 ? 'mobile.png' : 'marketplace.png'),
        fullPage: true,
        animations: 'disabled',
      });
    }
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test('automated accessibility checks in ' + colorScheme + ' mode', async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Farm Fresh Brown Eggs' })).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(
      result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
    ).toEqual([]);
  });
}
