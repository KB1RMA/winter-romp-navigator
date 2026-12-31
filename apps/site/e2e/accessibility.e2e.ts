import { expect, test } from '@playwright/test';
import { expectAccessible } from '@romp/ui/accessibility';

test('every page is accessible', async ({ page, request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const listed = [...sitemap.matchAll(/<loc>([^<]+)/g)].map(
    ([, address = '']) => new URL(address).pathname,
  );
  expect(listed).toContain('/');

  // One after another: they share the page.
  await [...listed, '/nothing'].reduce(async (earlier, path) => {
    await earlier;
    await test.step(path, async () => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectAccessible(page);
    });
  }, Promise.resolve());
});
