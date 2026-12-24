import { expect, test, type Page } from '@playwright/test'
import { expectFadeOnly, stops } from './rules/motion'

/** Draws two lists, a card in the first, a fraction of a pixel off the grid:
 *  plain DOM, since the flight moves the card. */
const mount = (page: Page) =>
  page.evaluate(() => {
    document.getElementById('lists')?.remove()
    document.body.insertAdjacentHTML(
      'beforeend',
      `<main id="lists" style="display: flex; gap: 10.3rem; padding-top: 0.33px">
        <ul id="from" style="min-height: 6rem; list-style: none"><li id="card">Card</li></ul>
        <div style="padding-top: 3.1rem"><ul id="to" style="min-height: 6rem; list-style: none"></ul></div>
      </main>`,
    )
  })

/** Moves the card to the second list and flies it from where it was, with
 *  `lift`; resolves to the flight's animations, held at their start, and
 *  leaves `window.landed` the promise `fly` returned. */
const flyCard = (page: Page, lift = false) =>
  page.evaluate((lift) => {
    const card = document.getElementById('card')!
    const from = card.getBoundingClientRect()
    document.getElementById('to')!.append(card)
    const to = card.getBoundingClientRect()
    ;(window as { moved?: number[] }).moved = [
      from.left - to.left,
      from.top - to.top,
    ]
    const landed = window.harness.ui.fly(card, from, { lift })
    ;(window as { landed?: Promise<void> }).landed = landed
    return card
      .getAnimations()
      .filter((animation) => !(animation instanceof CSSTransition))
      .map((animation) => {
        animation.pause()
        const effect = animation.effect as KeyframeEffect
        const [start] = effect.getKeyframes()
        return {
          from:
            start!.translate ?? start!.transform ?? `opacity ${start!.opacity}`,
          composite: effect.composite,
          easing: effect.getTiming().easing,
          duration: effect.getTiming().duration,
        }
      })
  }, lift)

const play = (page: Page) =>
  page.evaluate(() => document.getAnimations().forEach((a) => a.play()))

const landed = (page: Page) =>
  page.evaluate(() => (window as { landed?: Promise<void> }).landed)

const card = (page: Page) => page.locator('#card')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await mount(page)
})

test('the card flies back to its new place on an arc: x eases in and out, y eases out, in whole pixels over 250 ms', async ({
  page,
}) => {
  const flight = await flyCard(page)
  const [dx, dy] = (
    await page.evaluate(() => (window as { moved?: number[] }).moved!)
  ).map(Math.round)
  expect(flight).toEqual([
    {
      from: `${dx}px`,
      composite: 'replace',
      easing: 'cubic-bezier(0.77, 0, 0.175, 1)',
      duration: 250,
    },
    {
      from: `translateY(${dy}px)`,
      composite: 'add',
      easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
      duration: 250,
    },
  ])
  await play(page)
  await landed(page)
  expect(await card(page).evaluate((el) => el.getAnimations().length)).toBe(0)
})

test('with lift it is raised for the flight, and settles back once it lands', async ({
  page,
}) => {
  await flyCard(page, true)
  await expect(card(page)).toHaveAttribute('data-lifted', '')
  await expect(card(page)).toHaveClass('mc-lift')
  expect(
    await card(page).evaluate((el) => {
      for (const lift of el.getAnimations())
        if (lift instanceof CSSTransition) lift.finish()
      return getComputedStyle(el).scale
    }),
  ).toBe('1.03')
  await play(page)
  await landed(page)
  await expect(card(page)).not.toHaveAttribute('data-lifted')
  await expect(card(page)).not.toHaveClass('mc-lift')
  expect(await card(page).evaluate((el) => getComputedStyle(el).scale)).toBe(
    'none',
  )
})

test('a second lifted flight just after the first stays lifted all the way, and settles once it lands', async ({
  page,
}) => {
  const lifts = await page.evaluate(async () => {
    const { fly } = window.harness.ui
    const card = document.getElementById('card')!
    const hop = (to: string) => {
      const from = card.getBoundingClientRect()
      document.getElementById(to)!.append(card)
      return fly(card, from, { lift: true })
    }
    const look = () =>
      `${card.classList.contains('mc-lift')} ${card.hasAttribute('data-lifted')}`
    await hop('to')
    // Before the first flight's lift has settled.
    const second = hop('from')
    const seen: string[] = []
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve, 60))
      seen.push(look())
    }
    await second
    return seen
  })
  expect(lifts).toEqual(['true true', 'true true', 'true true'])
  await expect(card(page)).not.toHaveAttribute('data-lifted')
  await expect(card(page)).not.toHaveClass('mc-lift')
})

test('under both stops it fades in where it lands', async ({ page }) => {
  await stops(page, async () => {
    await mount(page)
    const flight = await flyCard(page, true)
    expect(flight.map(({ from }) => from)).toEqual(['opacity 0'])
    await expectFadeOnly(card(page))
    await expect(card(page)).not.toHaveAttribute('data-lifted')
    await play(page)
    await landed(page)
  })
})

test('after a key press it lands at once', async ({ page }) => {
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await page.keyboard.press('Space')
  expect(await flyCard(page, true)).toEqual([])
  await landed(page)
  await expect(card(page)).not.toHaveAttribute('data-lifted')
})
