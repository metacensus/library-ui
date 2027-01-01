import { expect, test, type Page } from './shared'
import {
  expectFadeOnly,
  expectInstant,
  landed,
  slow,
  stops,
  transitions,
} from './rules/motion'

/** Mounts a closed Disclosure over one field, in a form with a reset. */
const mount = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'form',
        null,
        h(ui.Disclosure, {
          label: 'More options',
          children: h(ui.Field, {
            children: [
              h(ui.Label, { key: 'label' }, 'Protocol'),
              h(ui.Input, { key: 'control', name: 'protocol' }),
            ],
          }),
        }),
        h('button', { type: 'reset' }, 'Reset'),
      ),
    )
  })

const summary = (page: Page) => page.locator('.mc-disclosure-summary')
const chevron = (page: Page) => page.locator('.mc-disclosure-chevron')
const body = (page: Page) => page.locator('.mc-disclosure-body')
/** The chevron's longest transition, in seconds: read as a duration, so a
 *  turn that ends before it is read still counts. */
const turn = (page: Page) =>
  chevron(page).evaluate((el) =>
    Math.max(
      ...getComputedStyle(el).transitionDuration.split(',').map(parseFloat),
    ),
  )
const rotate = (page: Page) =>
  chevron(page).evaluate((el) => getComputedStyle(el).rotate)

test.beforeEach(async ({ page }) => {
  await mount(page)
})

test('opening turns the chevron and its content rises; under reduced motion the content only fades and the chevron turns at once', async ({
  page,
}) => {
  expect(await turn(page)).toBeGreaterThan(0)
  await summary(page).click()
  await landed(page)
  expect(await rotate(page)).toBe('90deg')
  await summary(page).click()
  await landed(page)
  await stops(page, async () => {
    const undo = await slow(page, ':root')
    await summary(page).click()
    await expect(body(page)).toHaveClass(/mc-rise/)
    await expectFadeOnly(body(page))
    await undo()
    expect(await turn(page)).toBe(0)
    expect(await rotate(page)).toBe('90deg')
    await landed(page)
    await summary(page).click()
    await landed(page)
  })
})

test('open by default, its content shows still on first paint, and rises when the reader opens it again', async ({
  page,
}) => {
  const rose = page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        let rose = false
        new MutationObserver(() => {
          const body = document.querySelector('.mc-disclosure-body')
          rose ||= !!body?.matches('.mc-rise') || !!body?.getAnimations().length
        }).observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
        })
        // The browser fires `toggle` for the open section a task after it is
        // inserted; two frames on, any rise it caused has begun.
        document.addEventListener(
          'toggle',
          () =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => resolve(rose)),
            ),
          { capture: true, once: true },
        )
      }),
  )
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.Disclosure, {
        label: 'More options',
        defaultOpen: true,
        children: h('p', null, 'Body'),
      }),
    )
  })
  expect(await rose).toBe(false)
  await expect(body(page)).not.toHaveClass(/mc-rise/)
  await summary(page).click()
  await expect(page.locator('details')).not.toHaveAttribute('open')
  await summary(page).click()
  await expect(body(page)).toHaveClass(/mc-rise/)
})

test('opened by a key, it lands at once', async ({ page }) => {
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await summary(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('details')).toHaveAttribute('open')
  await expectInstant(chevron(page))
  await expectInstant(body(page))
})

test('closing by pointer fades the content out while it stays rendered, then it is gone; under both stops it only fades', async ({
  page,
}) => {
  await summary(page).click()
  await landed(page)
  const undo = await slow(page, ':root')
  await summary(page).click()
  await expect(page.locator('details')).not.toHaveAttribute('open')
  expect(await turn(page)).toBeGreaterThan(0)
  await expect(body(page)).toBeVisible()
  expect(await transitions(body(page))).toHaveProperty('opacity')
  await undo()
  await summary(page).click()
  await landed(page)
  await stops(page, async () => {
    const undo = await slow(page, ':root')
    await summary(page).click()
    await expect(body(page)).toBeVisible()
    await expectFadeOnly(body(page))
    await undo()
    await summary(page).click()
    await landed(page)
  })
})

test('closed by pointer, the content is gone once it has faded', async ({
  page,
}) => {
  await summary(page).click()
  await landed(page)
  await summary(page).click()
  await expect(body(page)).toBeHidden()
})

test('closed by a key, it lands at once', async ({ page }) => {
  await summary(page).click()
  await landed(page)
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await summary(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('details')).not.toHaveAttribute('open')
  await expectInstant(chevron(page))
  await expect(body(page)).toBeHidden()
})

test('the summary counts what is set, and a reset counts again', async ({
  page,
}) => {
  await summary(page).click()
  await page.getByLabel('Protocol').fill('P-1')
  await expect(page.locator('.mc-disclosure-count')).toHaveText('1 set')
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(page.locator('.mc-disclosure-count')).toHaveCount(0)
})
