import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

const SIZES = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
];

/** Colors and layout differ in each, so a page can be fine in one and not in another. */
const LOOKS = (['light', 'dark'] as const).flatMap((colorScheme) =>
  SIZES.map((size) => ({ colorScheme, size })),
);
type Look = (typeof LOOKS)[number];

const problemsIn = async (page: Page, { colorScheme, size }: Look) => {
  await page.emulateMedia({ colorScheme });
  await page.setViewportSize(size);
  const { violations } = await new AxeBuilder({ page })
    // Part of WCAG 2.2 AA, but off unless asked for.
    .options({ rules: { 'target-size': { enabled: true } } })
    .analyze();

  return violations.flatMap(({ id, nodes }) =>
    nodes.map(
      ({ target, failureSummary }) =>
        `${id}, ${colorScheme}, ${size.width} wide: ${target.join(' ')}\n${failureSummary ?? ''}`,
    ),
  );
};

/** Checks the page as it is now with axe, in light and dark, on a phone and a desktop. */
export const expectAccessible = async (page: Page) => {
  // One after another: they share the page.
  const problems = await LOOKS.reduce<Promise<string[]>>(
    async (earlier, look) => [
      ...(await earlier),
      ...(await problemsIn(page, look)),
    ],
    Promise.resolve([]),
  );
  expect(problems.join('\n\n')).toBe('');
};
