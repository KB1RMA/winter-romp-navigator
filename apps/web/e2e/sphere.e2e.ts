import { expect, type Page, test } from '@playwright/test';
import { ADMIN, answerAs } from './api.ts';

const sphereOf = (page: Page) =>
  page.getByRole('button', { name: /^Map facing/ });

const open = async (page: Page) => {
  await answerAs(page, ADMIN);
  await page.goto('/');
  await expect(sphereOf(page)).toBeVisible({ timeout: 60_000 });
  // The map tilts into place first.
  await expect(sphereOf(page)).toHaveAccessibleName(/facing N, tilted 55/);
};

test('dragging the sphere turns and tilts the map, and a tap faces north', async ({
  page,
}) => {
  await open(page);
  const sphere = sphereOf(page);
  const box = await sphere.boundingBox();
  if (!box) throw new Error('The sphere has no place');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 90, y + 30, { steps: 5 });
  await expect(sphere).toHaveAccessibleName(/facing W, tilted 25/);
  // Still grown, though the mouse has left it.
  await expect.poll(async () => (await sphere.boundingBox())?.width).toBe(88);
  await page.mouse.up();
  await expect.poll(async () => (await sphere.boundingBox())?.width).toBe(52);

  await sphere.click();
  await expect(sphere).toHaveAccessibleName(/facing N, tilted 25/);
  await sphere.press('ArrowUp');
  await expect(sphere).toHaveAccessibleName(/facing N, tilted 35/);
});

[
  { width: 1000, height: 500 },
  { width: 1000, height: 560 },
  { width: 1000, height: 600 },
  { width: 420, height: 700 },
].forEach((viewport) => {
  test(`nothing covers the map's buttons at ${viewport.width} by ${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await open(page);

    const overlaps = await page.evaluate(() => {
      const boxes = [
        ...document.querySelectorAll(
          '[data-tools] button, .maplibregl-ctrl-group button, button[aria-label^="Map facing"]',
        ),
      ].map((button) => ({
        name: button.getAttribute('aria-label') ?? '',
        box: button.getBoundingClientRect(),
      }));

      return boxes.flatMap((one, index) =>
        boxes
          .slice(index + 1)
          .filter(
            ({ box }) =>
              box.left < one.box.right - 1 &&
              box.right > one.box.left + 1 &&
              box.top < one.box.bottom - 1 &&
              box.bottom > one.box.top + 1,
          )
          .map(({ name }) => `${one.name} and ${name}`),
      );
    });
    expect(overlaps).toEqual([]);
  });
});

[
  { width: 420, height: 700 },
  { width: 800, height: 450 },
].forEach((viewport) => {
  test(`a notice clears the zoom buttons at ${viewport.width} by ${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await open(page);
    // Nobody gave permission, so the browser refuses.
    await page.getByRole('button', { name: 'Show my location' }).click();
    const notice = page.getByText('No location').locator('..');
    await expect(notice).toBeVisible();
    const said = await notice.boundingBox();
    const zoom = await page
      .getByRole('button', { name: 'Zoom in' })
      .boundingBox();
    expect((said?.x ?? 0) + (said?.width ?? Infinity)).toBeLessThanOrEqual(
      zoom?.x ?? 0,
    );
  });
});
