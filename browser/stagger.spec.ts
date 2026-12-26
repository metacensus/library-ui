import { expect, test, type Page } from '@playwright/test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Stagger } from '@metacensus/library-ui'
import {
  expectFadeOnly,
  expectInstant,
  expectWithin,
  stops,
} from './rules/motion'

type Mount = {
  on?: 'mount' | 'view'
  /** Puts the list below the fold. */
  below?: boolean
  /** Sets the first item's `--mc-i` inline. */
  first?: number
  /** Holds every animation where it starts. */
  hold?: boolean
}

/** Mounts a Stagger list of six items. */
const mount = (page: Page, { on, below, first, hold }: Mount = {}) =>
  page.evaluate(
    async ({ on, below, first, hold }) => {
      const { ui, h, mount } = window.harness
      await mount(
        h(
          'main',
          null,
          h('h1', null, 'Stagger'),
          below && h('div', { style: { height: '200vh' } }),
          h(
            ui.Stagger,
            { as: 'ul', on },
            ['A', 'B', 'C', 'D', 'E', 'F'].map((item, i) =>
              h(
                'li',
                {
                  key: item,
                  style:
                    i === 0 && first !== undefined ? { '--mc-i': first } : {},
                },
                item,
              ),
            ),
          ),
        ),
      )
      if (hold) document.getAnimations().forEach((a) => a.pause())
    },
    { on, below, first, hold },
  )

const list = (page: Page) => page.locator('.mc-stagger')

/** Each item's animation: its name, delay and duration in ms. */
const timings = (page: Page) =>
  list(page).evaluate((el) =>
    [...el.children].map((item) => {
      const [animation] = item.getAnimations() as CSSAnimation[]
      if (!animation) return 'none'
      const { delay, duration } = animation.effect!.getComputedTiming()
      return `${animation.animationName} ${Math.round(delay!)} ${Math.round(Number(duration))}`
    }),
  )

const play = (page: Page) =>
  page.evaluate(() => document.getAnimations().forEach((a) => a.play()))

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test.describe('with JS disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('the server markup shows every item', async ({ page }) => {
    await page.route('/stagger', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Stagger</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(
          h(Stagger, { as: 'ul', on: 'view' }, h('li', null, 'Served')),
        )}</body></html>`,
      }),
    )
    await page.goto('/stagger')
    await expect(page.getByText('Served')).toBeVisible()
  })
})

test('on mount each item rises in 30 ms after the one before, the fourth onward together, all within 300 ms', async ({
  page,
}) => {
  await mount(page, { hold: true })
  expect(await timings(page)).toEqual([
    'mc-rise-in 0 200',
    'mc-rise-in 30 200',
    'mc-rise-in 60 200',
    'mc-rise-in 90 200',
    'mc-rise-in 90 200',
    'mc-rise-in 90 200',
  ])
  await expectWithin(list(page), 300)
  await play(page)
  await expect(list(page)).toHaveAttribute('data-settled', '')
  expect(await timings(page)).toEqual(Array(6).fill('none'))
})

test('an item may set its own step', async ({ page }) => {
  await mount(page, { first: 2, hold: true })
  expect((await timings(page))[0]).toBe('mc-rise-in 60 200')
})

test('once settled, an item added lands at once, and so does a re-render', async ({
  page,
}) => {
  await mount(page)
  await expect(list(page)).toHaveAttribute('data-settled', '')
  // The same list rendered again, under the same key.
  await mount(page, { hold: true })
  expect(await timings(page)).toEqual(Array(6).fill('none'))
  await list(page).evaluate((el) => el.append(document.createElement('li')))
  expect(await timings(page)).toEqual(Array(7).fill('none'))
})

test('on view, a list below the fold is hidden until scrolled to, then staggers in once', async ({
  page,
}) => {
  await mount(page, { on: 'view', below: true })
  await expect(list(page)).toHaveAttribute('data-arrival', 'armed')
  expect(
    await list(page).evaluate(
      (el) => getComputedStyle(el.firstElementChild!).opacity,
    ),
  ).toBe('0')
  await list(page).scrollIntoViewIfNeeded()
  await expect(list(page)).toHaveAttribute('data-arrival', 'in')
  await expect(list(page)).toHaveAttribute('data-settled', '')
  expect(
    await list(page).evaluate(
      (el) => getComputedStyle(el.lastElementChild!).opacity,
    ),
  ).toBe('1')
})

test('on view, a list in view at mount shows plainly', async ({ page }) => {
  await mount(page, { on: 'view' })
  await expect(list(page)).toHaveAttribute('data-arrival', 'shown')
  expect(await timings(page)).toEqual(Array(6).fill('none'))
})

test('under both stops the items only fade in, still staggered', async ({
  page,
}) => {
  await stops(page, async () => {
    await mount(page, { hold: true })
    expect((await timings(page))[3]).toBe('mc-rise-in 90 200')
    await expectFadeOnly(list(page))
    await page.evaluate(() => window.harness.mount(null))
  })
})

test('after a key press the list lands at once', async ({ page }) => {
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await page.keyboard.press('a')
  await mount(page, { hold: true })
  await expectInstant(list(page).locator('li'))
})
