import AxeBuilder from '@axe-core/playwright'
import { faded } from './rules/fade'
import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { LoadingState } from '@metacensus/library-ui'
import { expectFadeOnly, stops } from './rules/motion'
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
          onRetry: () => {
            window.calls.push(['retry'])
          },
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
    // The loading state fades in once its delay has passed.
    await expect(page.getByText('Loading papers').first()).toBeVisible()
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await faded(page)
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
  expect(await start('.mc-view-state-actions a')).toBe(
    await start('.mc-view-state-title'),
  )
})

test('a Skeleton pulses, after a key press too, and holds still under reduced motion', async ({
  page,
}) => {
  const skeleton = page.locator('.mc-skeleton').first()
  const range = () =>
    skeleton.evaluate(async (el) => {
      const [pulse] = el.getAnimations()
      const seen = new Set<string>()
      for (const at of [0, 0.25, 0.5, 0.75]) {
        pulse!.currentTime =
          Number(pulse!.effect!.getComputedTiming().duration) * at
        seen.add(getComputedStyle(el).opacity)
      }
      return seen.size
    })
  expect(await range()).toBeGreaterThan(1)
  await page.evaluate(() => (document.documentElement.dataset.mcInput = 'key'))
  expect(await range()).toBeGreaterThan(1)
  await page.evaluate(() => delete document.documentElement.dataset.mcInput)
  await stops(page, async () => {
    expect(await range()).toBe(1)
    await expectFadeOnly(skeleton)
  })
})

/** Mounts one view moving between loading, empty and error on a button, each
 *  holding `reserve`, and a LoadingState that turns slow after 500ms. */
async function views(page: Page) {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const reserve = '15rem'
    const render = (at: number) =>
      mount(
        h(
          'main',
          null,
          h(
            'button',
            { id: 'next', onClick: () => void render(at + 1) },
            'Next',
          ),
          h(
            'div',
            { id: 'view' },
            at === 0 && h(ui.LoadingState, { reserve, shape: 'rows' }),
            at === 1 && h(ui.EmptyState, { reserve, title: 'None yet' }),
            at === 2 && h(ui.ErrorState, { reserve, children: 'Down' }),
          ),
          h(ui.LoadingState, {
            id: 'slow',
            label: 'Loading papers',
            slowAfter: 500,
            onRetry() {},
          }),
        ),
      )
    return render(0)
  })
}

test('reserve holds the block size from loading to empty to error', async ({
  page,
}) => {
  await views(page)
  const height = () =>
    page.locator('#view').evaluate((el) => el.getBoundingClientRect().height)
  const heights = []
  for (let i = 0; i < 3; i++) {
    heights.push(await height())
    await page.locator('#next').click()
  }
  expect(heights).toEqual([240, 240, 240])
})

test('loading fades in only once --mc-delay-wait, 300ms, has passed', async ({
  page,
}) => {
  await views(page)
  const timing = await page.locator('#view .mc-loading').evaluate((el) => {
    const [fade] = el
      .getAnimations()
      .filter((a) => (a as CSSAnimation).animationName === 'mc-appear')
    return fade!.effect!.getComputedTiming().delay
  })
  expect(timing).toBe(300)
})

test('past slowAfter the label says the wait is long, with a retry', async ({
  page,
}) => {
  await views(page)
  const slow = page.locator('#slow')
  await expect(slow.getByRole('status')).toHaveText(
    'Still loading. This is taking longer than usual.',
  )
  await expect(slow.getByRole('button', { name: 'Try again' })).toBeVisible()
})

test('the loading state says it is loading in words, not by a spinner alone', async ({
  page,
}) => {
  await expectSaidInWords(page.getByRole('status'), 'Loading papers')
})

/** Runs in the page, so no round trip eats into the times: a LoadingState
 *  over `first` ms with no view, then over the view for `then` ms more with
 *  `loading` on, sampled each frame. `then` 0 ends the wait at once. */
const run = (page: Page, first: number, then: number) =>
  page.evaluate(
    async ([first, then]) => {
      const { ui, h, mount } = window.harness
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
      const draw = (loading: boolean, view: boolean) =>
        mount(
          h(
            'main',
            null,
            h(
              ui.LoadingState,
              { label: 'Loading papers', loading },
              view ? h('p', { id: 'view' }, 'The papers') : undefined,
            ),
          ),
        )
      const seen = {
        skeleton: 0,
        skeletonAt: NaN,
        viewAt: NaN,
        viewOpacity: 1,
        leaving: NaN,
        entering: NaN,
        dimmed: 1,
        dimmedFrom: NaN,
        dimmedTo: NaN,
        barMax: 0,
        busy: [] as (string | null)[],
        transition: '',
      }
      // Every time is on this one clock, from before the first draw; the view's
      // arrival is read from the DOM's own mutation, not from a frame that a
      // loaded machine draws late.
      const start = performance.now()
      const arrival = new MutationObserver(() => {
        if (document.querySelector('#view') && Number.isNaN(seen.viewAt))
          seen.viewAt = performance.now() - start
      })
      arrival.observe(document.body, { childList: true, subtree: true })
      let live = true
      let lastBox: Element | null = null
      const frame = () => {
        const now = performance.now() - start
        const skeleton = document.querySelector<HTMLElement>('.mc-loading')
        const opacity = skeleton
          ? Number(getComputedStyle(skeleton).opacity)
          : 0
        seen.skeleton = Math.max(seen.skeleton, opacity)
        if (opacity > 0.05 && Number.isNaN(seen.skeletonAt))
          seen.skeletonAt = now
        const box = document.querySelector<HTMLElement>('.mc-loading-view')
        // Firefox answers a first read of an inserted box with its settled
        // style, before its starting style has drawn a frame.
        const fresh = box !== null && box !== lastBox
        lastBox = box
        if (box && !fresh) {
          const style = getComputedStyle(box)
          seen.dimmed = Math.min(seen.dimmed, Number(style.opacity))
          if (Number(style.opacity) < 1 && Number.isNaN(seen.dimmedFrom))
            seen.dimmedFrom = now
          if (
            !Number.isNaN(seen.dimmedFrom) &&
            Number.isNaN(seen.dimmedTo) &&
            !box.parentElement!.hasAttribute('data-refreshing')
          )
            seen.transition = style.transitionDuration
          const bar = document.querySelector('.mc-refresh-bar')
          if (bar)
            seen.barMax = Math.max(
              seen.barMax,
              Number(getComputedStyle(bar).opacity),
            )
        }
        const leaving = document.querySelector('.mc-loading-leaving')
        if (leaving && Number.isNaN(seen.leaving))
          seen.leaving = leaving.getAnimations()[0]!.effect!.getComputedTiming()
            .duration as number
        if (box?.hasAttribute('data-entering') && Number.isNaN(seen.entering))
          seen.entering = box.getAnimations()[0]!.effect!.getComputedTiming()
            .duration as number
        if (live) requestAnimationFrame(frame)
      }
      await draw(true, false)
      frame()
      await wait(first)
      await draw(then > 0, true)
      if (then > 0) {
        await wait(then)
        seen.busy.push(
          document.querySelector('.mc-loading-view')!.getAttribute('aria-busy'),
        )
        await draw(false, true)
      }
      await wait(1500)
      live = false
      arrival.disconnect()
      return seen
    },
    [first, then] as const,
  )

test('a load shorter than the delay draws the view at once and never shows the skeleton', async ({
  page,
}) => {
  const seen = await run(page, 100, 0)
  expect(seen.skeleton).toBe(0)
  // The view arrives before the 300ms delay could show the skeleton.
  expect(seen.viewAt).toBeLessThan(290)
  expect(Number.isNaN(seen.leaving)).toBe(true)
  expect(Number.isNaN(seen.entering)).toBe(true)
})

test('a shown skeleton holds 500ms, then leaves in less time than the view takes to enter', async ({
  page,
}) => {
  const seen = await run(page, 400, 0)
  expect(seen.skeletonAt).toBeGreaterThan(250)
  // The view was ready at 400ms, and waits for the minimum: the skeleton
  // drew at 300ms, so the view comes no sooner than 800ms.
  expect(seen.viewAt).toBeGreaterThan(780)
  expect(seen.leaving).toBe(150)
  expect(seen.entering).toBe(200)
  await expect(page.locator('.mc-loading-leaving')).toHaveCount(0)
  await expect(page.locator('#view')).toBeVisible()
})

test('a refetch shorter than the delay never dims the view or shows the bar, and one that was shown holds both for 500ms, then eases them back over 150ms', async ({
  page,
}) => {
  const quick = await run(page, 0, 100)
  expect(quick.busy).toEqual(['true'])
  expect(quick.dimmed).toBe(1)
  expect(quick.barMax).toBe(0)
  const slow = await run(page, 0, 450)
  expect(slow.busy).toEqual(['true'])
  expect(slow.dimmed).toBeCloseTo(0.6, 2)
  expect(slow.barMax).toBe(1)
  // The dim began past the delay, and eases back at the exit duration.
  expect(slow.dimmedFrom).toBeGreaterThan(280)
  expect(slow.transition).toBe('0.15s')
  await expect(page.locator('.mc-loading-view')).toHaveCSS('opacity', '1')
  await expect(page.locator('.mc-loading-root')).not.toHaveAttribute(
    'data-refreshing',
  )
})

test('over a held view the label is announced once, in a status beside the busy box', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.LoadingState, { label: 'Loading papers' }, h('p', null, 'Papers')),
      ),
    )
  })
  await expect(page.getByRole('status')).toHaveText('Loading papers')
  const box = page.locator('.mc-loading-view')
  await expect(box).toHaveAttribute('aria-busy', 'true')
  await expect(box.getByRole('status')).toHaveCount(0)
})
