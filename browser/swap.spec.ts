import { expect, test, type Page } from '@playwright/test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Swap } from '@metacensus/library-ui'
import { expectFadeOnly, expectInstant, slow, stops } from './rules/motion'

type Effect = 'fade' | 'blur' | 'up' | 'down'

/** Renders a Swap showing `value` as its content, `reserve` holding room for
 *  "Copied link", and with `hold` holds every animation where it starts. */
const show = (page: Page, value: string, effect: Effect, hold = false) =>
  page.evaluate(
    async ({ value, effect, hold }) => {
      const { ui, h, mount } = window.harness
      await mount(
        h(
          'main',
          null,
          h('h1', null, 'Swap'),
          h(
            'p',
            null,
            h(ui.Swap, {
              value,
              effect,
              reserve: ['Copied link'],
              children: value,
            }),
          ),
        ),
      )
      if (hold) document.getAnimations().forEach((a) => a.pause())
    },
    { value, effect, hold },
  )

const swap = (page: Page) => page.locator('.mc-swap')

/** Each copy in the box: its class or `in`, and its animation. */
const copies = (page: Page) =>
  swap(page).evaluate((el) =>
    [...el.children].map((copy) => {
      const [animation] = copy.getAnimations() as CSSAnimation[]
      const timing = animation?.effect!.getComputedTiming()
      return [
        copy.className || (copy.hasAttribute('data-swapped') ? 'in' : 'shown'),
        copy.textContent,
        animation
          ? `${animation.animationName} ${Math.round(Number(timing!.duration))}`
          : 'none',
      ].join(' ')
    }),
  )

const play = (page: Page) =>
  page.evaluate(() => document.getAnimations().forEach((a) => a.play()))

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test.describe('with JS disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('the server markup shows its content', async ({ page }) => {
    await page.route('/swap', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Swap</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(
          h(Swap, { value: 1, reserve: ['Copied'], children: 'Copy link' }),
        )}</body></html>`,
      }),
    )
    await page.goto('/swap')
    await expect(page.getByText('Copy link')).toBeVisible()
    await expect(page.getByText('Copied')).toBeHidden()
  })
})

test('the first render shows the content plainly, the box as wide as its widest reserve', async ({
  page,
}) => {
  await show(page, 'Copy', 'fade')
  expect(await copies(page)).toEqual([
    'shown Copy none',
    'mc-swap-reserve Copied link none',
  ])
  const [box, reserve] = await swap(page).evaluate((el) => [
    el.getBoundingClientRect().width,
    el.lastElementChild!.getBoundingClientRect().width,
  ])
  expect(box).toBe(reserve)
  await expect(page.getByText('Copied link')).toBeHidden()
})

for (const [effect, enter, exit] of [
  ['fade', 'mc-appear', 'mc-vanish'],
  ['blur', 'mc-swap-blur-in', 'mc-swap-blur-out'],
  ['up', 'mc-swap-roll-in', 'mc-swap-roll-out'],
  ['down', 'mc-swap-roll-in', 'mc-swap-roll-out'],
] as const)
  test(`${effect}: a new value enters first in the box as the old one leaves, hidden and inert, and then is gone`, async ({
    page,
  }) => {
    await show(page, 'Copy', effect)
    await show(page, 'Copied', effect, true)
    expect(await copies(page)).toEqual([
      `in Copied ${enter} 200`,
      `mc-swap-out Copy ${exit} 150`,
      'mc-swap-reserve Copied link none',
    ])
    const out = swap(page).locator('.mc-swap-out')
    await expect(out).toHaveAttribute('aria-hidden', 'true')
    await expect(out).toHaveAttribute('inert', '')
    await play(page)
    await expect(out).toHaveCount(0)
  })

test('blur starts the new copy blurred by 3px at 0.9; up rolls it in from below as the old one leaves upward, and down the reverse', async ({
  page,
}) => {
  await show(page, 'Copy', 'blur')
  await show(page, 'Copied', 'blur', true)
  expect(
    await swap(page).evaluate((el) => {
      const style = getComputedStyle(el.firstElementChild!)
      return [style.filter, style.scale]
    }),
  ).toEqual(['blur(3px)', '0.9'])

  for (const [effect, sign] of [
    ['up', 1],
    ['down', -1],
  ] as const) {
    await show(page, 'a', effect)
    await show(page, 'b', effect, true)
    const [enters, leaves] = await swap(page).evaluate((el) => {
      const out = el.querySelector('.mc-swap-out')!
      for (const a of out.getAnimations()) a.currentTime = 150
      return [
        getComputedStyle(el.firstElementChild!).translate,
        getComputedStyle(out).translate,
      ]
    })
    expect([enters, leaves], effect).toEqual([
      `0px ${sign * 100}%`,
      `0px ${-sign * 100}%`,
    ])
    await play(page)
  }
})

test('a second change while one copy leaves keeps at most one leaving', async ({
  page,
}) => {
  await show(page, 'One', 'fade')
  await show(page, 'Two', 'fade', true)
  await show(page, 'Three', 'fade', true)
  expect(await copies(page)).toEqual([
    'in Three mc-appear 200',
    'mc-swap-out Two mc-vanish 150',
    'mc-swap-reserve Copied link none',
  ])
})

test('a leaving copy that runs no animation goes at once', async ({ page }) => {
  await page.addStyleTag({ content: '.mc-swap-out { animation: none }' })
  await show(page, 'Copy', 'fade')
  await show(page, 'Copied', 'fade')
  await expect(swap(page).locator('.mc-swap-out')).toHaveCount(0)
})

test('under both stops every effect only fades', async ({ page }) => {
  await stops(page, async () => {
    for (const effect of ['fade', 'blur', 'up', 'down'] as const) {
      await show(page, `${effect} a`, effect)
      const undo = await slow(page, ':root')
      await show(page, `${effect} b`, effect, true)
      await expectFadeOnly(swap(page))
      await undo()
      await play(page)
    }
  })
})

test('after a key press a change lands at once', async ({ page }) => {
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await page.keyboard.press('Enter')
  for (const effect of ['fade', 'blur', 'up', 'down'] as const) {
    await show(page, `${effect} a`, effect)
    await show(page, `${effect} b`, effect, true)
    await expectInstant(swap(page).locator('> *'))
    await play(page)
  }
})
