import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { contrast, drawn } from './rules/contrast'
import { expectInstant, hold, release, stops } from './rules/motion'

const mount = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Votes'),
        h(ui.Meter, {
          label: 'For',
          value: 5,
          max: 12,
          valueText: '5 of 12 votes',
          tone: 'positive',
        }),
        h(ui.Meter, { 'aria-label': 'Storage used', value: 25, max: 100 }),
        h(ui.Meter, { label: 'Against', value: 0.5, tone: 'problem' }),
        h(ui.Meter, { label: 'Empty', value: 0, max: 12, tone: 'neutral' }),
        h(ui.Meter, { label: 'Full', value: 12, max: 12, tone: 'caution' }),
      ),
    )
  })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await mount(page)
})

test('the meter role carries its value, minimum, maximum and value text, and is named by its label or aria-label', async ({
  page,
}) => {
  const votes = page.getByRole('meter', { name: 'For' })
  await expect(votes).toHaveAttribute('aria-valuenow', '5')
  await expect(votes).toHaveAttribute('aria-valuemin', '0')
  await expect(votes).toHaveAttribute('aria-valuemax', '12')
  await expect(votes).toHaveAttribute('aria-valuetext', '5 of 12 votes')
  const storage = page.getByRole('meter', { name: 'Storage used' })
  await expect(storage).toHaveAttribute('aria-valuetext', '25%')
  await expect(page.getByRole('meter', { name: 'Against' })).toHaveAttribute(
    'aria-valuetext',
    '50%',
  )
  await expect(page.getByRole('meter')).toHaveCount(5)
})

test('aria-labelledby and aria-describedby name and describe the meter, and a null label is none', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Quorum'),
        h('p', { id: 'quorum' }, 'Quorum'),
        h('p', { id: 'rule' }, 'Seven votes carry it.'),
        h(ui.Meter, {
          label: 'Reached',
          'aria-labelledby': 'quorum',
          'aria-describedby': 'rule',
          value: 5,
          max: 7,
        }),
        h(ui.Meter, { label: null, 'aria-label': 'Turnout', value: 0.5 }),
      ),
    )
  })
  const reached = page.getByRole('meter', { name: 'Reached Quorum' })
  await expect(reached).toHaveAccessibleDescription('Seven votes carry it.')
  const turnout = page.getByRole('meter', { name: 'Turnout' })
  await expect(turnout).not.toHaveAttribute('aria-labelledby')
  await expect(page.locator('.mc-meter-label')).toHaveCount(1)
})

test('the value text shows beside the label, and the meter is no Tab stop', async ({
  page,
}) => {
  await expect(page.getByText('5 of 12 votes')).toBeVisible()
  expect(
    await page.evaluate(
      () => document.querySelectorAll('.mc-meter [tabindex]').length,
    ),
  ).toBe(0)
})

test('the fill’s width is the value’s share of the range', async ({ page }) => {
  const share = async (name: string) => {
    const meter = page.getByRole('meter', { name })
    const track = (await meter.boundingBox())!.width
    const fill = (await meter.locator('.mc-meter-fill').boundingBox())!.width
    return fill / (track - 2)
  }
  expect(await share('For')).toBeCloseTo(5 / 12, 2)
  expect(await share('Storage used')).toBeCloseTo(0.25, 2)
  expect(await share('Against')).toBeCloseTo(0.5, 2)
  expect(await share('Empty')).toBeCloseTo(0, 2)
  expect(await share('Full')).toBeCloseTo(1, 2)
})

test('a new value moves the fill from its old share; under each stop it lands at once', async ({
  page,
}) => {
  const show = (value: number) =>
    page.evaluate((value) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Votes'),
          h(ui.Meter, { label: 'For', value, max: 12, tone: 'positive' }),
        ),
      )
    }, value)
  // A CSS locator: Firefox crashes a tab whose meter Playwright names by its
  // aria-labelledby while the page reads it too (Mozilla bug 2090055).
  const fill = page.locator('.mc-meter-fill').first()
  // A transition starts only from a style the browser has computed.
  await fill.evaluate((el) => getComputedStyle(el).transform)
  await hold(page)
  await show(9)
  const moving = await fill.evaluate((el) =>
    el.getAnimations().map((a) => (a as CSSTransition).transitionProperty),
  )
  await release(page)
  expect(moving).toEqual(['transform'])
  await stops(page, async (stop) => {
    await show(stop === 'still' ? 3 : 9)
    await expectInstant(fill)
  })
})

test('in light and dark, each fill holds 3:1 against its track', async ({
  page,
}) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    for (const name of ['For', 'Storage used', 'Against', 'Empty', 'Full']) {
      const meter = page.getByRole('meter', { name })
      const [track] = await drawn(meter, ['background-color'])
      const [fill] = await drawn(meter.locator('.mc-meter-fill'), [
        'background-color',
      ])
      expect(
        contrast(fill!, track!),
        `${name}, ${scheme}`,
      ).toBeGreaterThanOrEqual(3)
    }
  }
})

test('axe finds nothing, in light and dark', async ({ page }) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
    })
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
      scheme,
    ).toEqual([])
  }
})
