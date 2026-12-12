import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'

/** WCAG 2.2 AA scan; fails the test on any violation. */
async function expectAccessible(page: Page) {
  // Scan the settled page, not a loading or refetching state.
  await expect(page.locator('[aria-busy="true"], .skeleton')).toHaveCount(0)
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  expect(
    violations.map(
      (v) =>
        `${v.id}: ${v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(' '))
          .join(', ')}`,
    ),
  ).toEqual([])
}

export const test = base.extend<{ a11y: (page: Page) => Promise<void> }>({
  page: async ({ page }, use) => {
    // Same starting point for every test: English, light theme.
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('e2e')) {
        sessionStorage.setItem('e2e', '1')
        localStorage.setItem('locale', 'en')
        localStorage.setItem('theme', 'light')
      }
    })
    await use(page)
  },
  a11y: async ({}, use) => use(expectAccessible),
})

export { expect }
