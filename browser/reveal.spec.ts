import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Reveal } from '@metacensus/library-ui'
import { expectFadeOnly, expectInstant, slow, stops } from './rules/motion'

/** A link at the top, then the reveals, `below` the fold or in view. */
const mount = async (page: Page, below = true, still?: 'stored') => {
  await page.goto('/')
  await page.evaluate(
    ([below, still]) => {
      const { ui, h, mount } = window.harness
      if (still) localStorage.setItem('mc-motion', 'still')
      // As a consumer's <head> does, before the page draws.
      new Function(ui.displayScript)()
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Reveal'),
          h('a', { href: '#top' }, 'Top'),
          below && h('div', { style: { height: '200vh' } }),
          h(ui.Reveal, null, h('a', { href: '#first' }, 'First')),
          h(ui.Reveal, { as: 'section' }, 'Second'),
        ),
      )
    },
    [below, still] as const,
  )
}

const first = (page: Page) => page.locator('.mc-reveal').first()

const look = (reveal: Locator) =>
  reveal.evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      opacity: style.opacity,
      translate: style.translate,
      animations: el.getAnimations().length,
    }
  })

const shown = { opacity: '1', translate: 'none', animations: 0 }
/** Armed under a stop: hidden, and not lowered. */
const stopped = { ...shown, translate: '0px' }

/** Once `reveal` is armed, scrolls it into view and holds its transition
 *  where it starts. */
const arrive = async (reveal: Locator) => {
  await expect(reveal).toHaveClass(/mc-reveal-armed/)
  await reveal.evaluate(
    (el) =>
      new Promise<void>((resolve) => {
        new MutationObserver((_, observer) => {
          if (!el.classList.contains('mc-reveal-in')) return
          observer.disconnect()
          el.getAnimations().forEach((a) => a.pause())
          resolve()
        }).observe(el, { attributes: true })
        el.scrollIntoView()
      }),
  )
}

/** Resolves once every observer made so far has reported on `reveal`, and
 *  what they set has rendered. */
const reported = (reveal: Locator) =>
  reveal.evaluate(
    (el) =>
      new Promise<void>((resolve) => {
        const observer = new IntersectionObserver(() => {
          observer.disconnect()
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        })
        observer.observe(el)
      }),
  )

test.describe('with JS disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('the server markup shows its content', async ({ page }) => {
    await page.route('/reveal', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Reveal</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(
          h(Reveal, null, 'Served'),
        )}</body></html>`,
      }),
    )
    await page.goto('/reveal')
    await expect(page.getByText('Served')).toBeVisible()
    expect(await look(page.locator('.mc-reveal'))).toEqual(shown)
  })
})

test('a Reveal in view at mount stays shown and never animates', async ({
  page,
}) => {
  await mount(page, false)
  await reported(first(page))
  await expect(first(page)).toHaveAttribute('class', 'mc-reveal')
  expect(await look(first(page))).toEqual(shown)
})

test('below the fold it is hidden until scrolled to, then fades in and rises once', async ({
  page,
}) => {
  await mount(page)
  const second = page.locator('.mc-reveal').nth(1)
  await expect(first(page)).toHaveClass(/mc-reveal-armed/)
  expect((await look(first(page))).opacity).toBe('0')

  await second.scrollIntoViewIfNeeded()
  await expect(first(page)).toHaveClass(/mc-reveal-in/)
  expect((await look(first(page))).animations).toBeGreaterThan(0)
  expect(
    await second.evaluate((el) => {
      const { transitionDuration, transitionTimingFunction } =
        getComputedStyle(el)
      return [transitionDuration, transitionTimingFunction]
    }),
  ).toEqual([
    '0.2s, 0.2s',
    'cubic-bezier(0.23, 1, 0.32, 1), cubic-bezier(0.23, 1, 0.32, 1)',
  ])
  await expect.poll(() => look(first(page))).toEqual(shown)
  await expect.poll(() => look(second)).toEqual(shown)

  await page.evaluate(() => window.scrollTo(0, 0))
  await reported(first(page))
  await second.scrollIntoViewIfNeeded()
  await reported(first(page))
  await expect(first(page)).toHaveClass(/mc-reveal-in/)
  expect(await look(first(page))).toEqual(shown)
})

test('a Reveal above the view at hydration stays shown as it is scrolled back to', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(async () => {
    const { ui, h, mount } = window.harness
    const spacer = h('div', { key: 'spacer', style: { height: '300vh' } })
    await mount(h('main', null, h('div', { key: 'above' }), spacer))
    await new Promise(requestAnimationFrame)
    window.scrollTo(0, document.body.scrollHeight)
    return mount(
      h('main', null, h(ui.Reveal, { key: 'above' }, 'Passed'), spacer),
    )
  })
  await reported(first(page))
  await expect(first(page)).toHaveAttribute('class', 'mc-reveal')
  await page.evaluate(() => window.scrollTo(0, 0))
  await reported(first(page))
  await expect(first(page)).toHaveAttribute('class', 'mc-reveal')
  expect(await look(first(page))).toEqual(shown)
})

/** A box 50vh tall, in view, whose Reveal sits under a `spacer`. */
const box = async (page: Page, spacer: string) => {
  await page.goto('/')
  await page.evaluate((spacer) => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(
          'div',
          {
            tabIndex: 0,
            role: 'region',
            'aria-label': 'Box',
            style: { height: '50vh', overflowY: 'auto' },
          },
          h('div', { style: { height: spacer } }),
          h(ui.Reveal, null, 'Boxed'),
        ),
      ),
    )
  }, spacer)
}

test('a Reveal below the fold of a scrolling box reveals as the box scrolls to it', async ({
  page,
}) => {
  await box(page, '200vh')
  await expect(first(page)).toHaveClass(/mc-reveal-armed/)
  expect((await look(first(page))).opacity).toBe('0')
  await first(page).scrollIntoViewIfNeeded()
  await expect(first(page)).toHaveClass(/mc-reveal-in/)
  await expect.poll(() => look(first(page))).toEqual(shown)
})

test("a Reveal below a box's edge but inside the viewport shows plainly", async ({
  page,
}) => {
  await box(page, '60vh')
  await reported(first(page))
  await expect(first(page)).toHaveAttribute('class', 'mc-reveal')
  await first(page).scrollIntoViewIfNeeded()
  expect(await look(first(page))).toEqual(shown)
})

for (const [name, still, reducedMotion] of [
  ['stored', 'stored', 'no-preference'],
  ['the OS', undefined, 'reduce'],
] as const)
  test(`stopped by ${name}, content below the fold fades in without lifting`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion })
    await mount(page, true, still)
    await expect(first(page)).toHaveClass(/mc-reveal-armed/)
    expect(await look(first(page))).toEqual({ ...stopped, opacity: '0' })
    await arrive(first(page))
    await expectFadeOnly(first(page))
    await expect.poll(() => look(first(page))).toEqual(shown)
  })

test('under both stops, armed content arrives by a fade alone', async ({
  page,
}) => {
  await stops(page, async (stop) => {
    // A mount loads the page again, dropping the class.
    await mount(page)
    if (stop === 'still')
      await page.evaluate(() => document.documentElement.classList.add('still'))
    const undo = await slow(page, ':root')
    await arrive(first(page))
    await expectFadeOnly(first(page))
    await undo()
  })
})

test('after a key press, armed content arrives at once', async ({ page }) => {
  await mount(page)
  await page.keyboard.press('a')
  await arrive(first(page))
  await expectInstant(first(page))
})

test('run against the OS, it lifts as it fades in', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('mc-motion', 'full'))
  await mount(page)
  await expect(first(page)).toHaveClass(/mc-reveal-armed/)
  expect((await look(first(page))).translate).toBe('0px 16px')
})

test('stopping animations drops the lift of armed content', async ({
  page,
}) => {
  await mount(page)
  await expect(first(page)).toHaveClass(/mc-reveal-armed/)
  await page.evaluate(() => document.documentElement.classList.add('still'))
  expect(await look(first(page))).toEqual({ ...stopped, opacity: '0' })
})

test('Tab to a link in an armed Reveal lands on it in view and opaque', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await expect(first(page)).toHaveClass(/mc-reveal-armed/)
  await page.getByRole('link', { name: 'Top' }).focus()
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  const link = page.getByRole('link', { name: 'First' })
  await expect(link).toBeFocused()
  await expect(link).toBeInViewport()
  expect((await look(first(page))).opacity).toBe('1')
})

test(
  'axe finds nothing in light or dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mount(page)
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      expect(
        (await new AxeBuilder({ page }).analyze()).violations,
        colorScheme,
      ).toEqual([])
    }
  },
)
