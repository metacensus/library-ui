import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { LoadingState } from '@metacensus/library-ui'
import { expectSaidInWords } from './rules/words'
import type { RefObject } from 'react'

/** Compile-only: `ref` is typed for Notice's div. (ErrorState's `ref` is not
 *  tested here.) */
export function typeChecks(ui: typeof window.harness.ui) {
  const divRef = { current: null } as RefObject<HTMLDivElement | null>
  ui.Notice({ ref: divRef, children: 'Saved.' })
}

test.beforeEach(async ({ page, javaScriptEnabled }) => {
  if (!javaScriptEnabled) return
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    return mount(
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
  await expect(page.getByRole('heading', { name: 'States' })).toBeVisible()
})

test(
  'axe reports no violations in light or dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      expect(
        (await new AxeBuilder({ page }).analyze()).violations,
        scheme,
      ).toEqual([])
    }
  },
)

/** How many times `main`'s accessibility tree reads the label. */
const labels = async (page: Page) =>
  (await page.locator('main').ariaSnapshot()).split('Loading papers').length - 1

test('the loading state announces its label once, and the error its message', async ({
  page,
}) => {
  await expect(page.getByRole('status')).toHaveText('Loading papers')
  expect(await labels(page)).toBe(1)
  await expect(page.getByRole('alert')).toContainText(
    'The server did not answer.',
  )
})

test.describe('with JS disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('the server markup reads the label once, from the visible label', async ({
    page,
  }) => {
    const html = renderToString(
      createElement(LoadingState, { label: 'Loading papers' }),
    )
    await page.setContent(`<main>${html}</main>`)
    await expect(page.getByRole('status')).toHaveText('')
    expect(await labels(page)).toBe(1)
  })
})

test('a LoadingState swapped in by a click mounts its region empty, then fills it', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    const render = (loading: boolean) =>
      mount(
        h(
          'main',
          null,
          loading
            ? h(ui.LoadingState, { label: 'Loading papers' })
            : h(
                'button',
                {
                  onClick: () => {
                    void render(true)
                    setTimeout(() => {
                      const region = document.querySelector('[role="status"]')
                      window.calls.push([region?.textContent ?? null])
                    })
                  },
                },
                'Load',
              ),
        ),
      )
    return render(false)
  })
  await page.getByRole('button', { name: 'Load' }).click()
  await expect.poll(() => page.evaluate(() => window.calls)).toEqual([['']])
  await expect(page.getByRole('status')).toHaveText('Loading papers')
  expect(await labels(page)).toBe(1)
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

test('the empty state’s words and action start at its start edge', async ({
  page,
}) => {
  const empty = page.locator('.mc-empty')
  expect(await empty.evaluate((el) => getComputedStyle(el).textAlign)).toBe(
    'start',
  )
  const start = async (selector: string) =>
    (await empty.locator(selector).boundingBox())!.x
  expect(await start('.mc-empty-action a')).toBe(await start('.mc-empty-title'))
})

test('the bars pulse until reduced motion stops them', async ({ page }) => {
  const animation = () =>
    page
      .locator('.mc-loading-bar')
      .first()
      .evaluate((el) => getComputedStyle(el).animationName)
  expect(await animation()).not.toBe('none')
  await page.evaluate(() => document.documentElement.classList.add('still'))
  expect(await animation()).toBe('none')
  await page.evaluate(() => document.documentElement.classList.remove('still'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await animation()).toBe('none')
})

test('the loading state says it is loading in words, not by a spinner alone', async ({
  page,
}) => {
  await expectSaidInWords(page.getByRole('status'), 'Loading papers')
})
