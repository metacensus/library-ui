import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    mount(
      h(
        'main',
        null,
        h('h1', null, 'States'),
        h(ui.LoadingState, { label: 'Loading papers' }),
        h(ui.EmptyState, {
          title: 'No papers yet',
          action: h(ui.Button, { href: '#upload' }, 'Upload a paper'),
          children: 'Papers you upload appear here.',
        }),
        h(ui.ErrorState, {
          title: 'The papers did not load',
          onRetry: () => window.calls.push(['retry']),
          children: 'The server did not answer.',
        }),
      ),
    )
  })
  // React commits after `mount` returns.
  await expect(page.getByRole('heading', { name: 'States' })).toBeVisible()
})

test('axe reports no violations in light or dark', async ({ page }) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    expect(
      (await new AxeBuilder({ page }).analyze()).violations,
      scheme,
    ).toEqual([])
  }
})

test('the loading state announces its label once, and the error its message', async ({
  page,
}) => {
  await expect(page.getByRole('status')).toHaveText('Loading papers')
  const tree = await page.locator('main').ariaSnapshot()
  expect(tree.split('Loading papers').length - 1, tree).toBe(1)
  await expect(page.getByRole('alert')).toContainText(
    'The server did not answer.',
  )
})

test('Tab reaches the empty state’s action, then the retry, and Enter calls onRetry', async ({
  page,
  browserName,
}) => {
  // WebKit tabs past links and buttons without Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.keyboard.press(tab)
  await expect(page.getByRole('link', { name: 'Upload a paper' })).toBeFocused()
  await page.keyboard.press(tab)
  await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused()
  await page.keyboard.press('Enter')
  expect(await page.evaluate(() => window.calls)).toEqual([['retry']])
})

test('the bars pulse until .still stops them', async ({ page }) => {
  const animation = () =>
    page
      .locator('.mc-loading-bar')
      .first()
      .evaluate((el) => getComputedStyle(el).animationName)
  expect(await animation()).not.toBe('none')
  await page.evaluate(() => document.documentElement.classList.add('still'))
  expect(await animation()).toBe('none')
})
