import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './shared'
import { contrast, drawn } from './rules/contrast'
import { landed } from './rules/motion'

type Props = {
  proposal?: string
  previewing?: boolean
  className?: string
}

const scan = async (page: Page) =>
  (
    await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
  ).violations

/** Mounts a ValueControl named Scope holding a paragraph. */
const mount = (page: Page, props: Props = {}) =>
  page.evaluate((props) => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Study'),
        h(ui.ValueControl, {
          name: 'Scope',
          value: 'Whole study',
          ...props,
          children: h('p', null, 'Pick a scope.'),
        }),
      ),
    )
  }, props)

const trigger = (page: Page) => page.locator('.mc-value-control-trigger')
/** The proposal's animation name and iteration count, as styled. */
const ring = (page: Page) =>
  page.evaluate(() => {
    const style = getComputedStyle(
      document.querySelector('.mc-value-control-proposal')!,
    )
    return style.animationName === 'none'
      ? []
      : [style.animationName, style.animationIterationCount]
  })

test('at rest it is named "name: value" and has no description', async ({
  page,
}) => {
  await mount(page)
  const button = page.getByRole('button', { name: 'Scope: Whole study' })
  await expect(button).toHaveAccessibleDescription('')
  await expect(page.locator('.mc-value-control-dot')).toHaveCount(0)
  await expect(button.locator('svg')).toHaveAttribute('aria-hidden', 'true')
})

test('a proposal is described "Proposed: …" and marked by an 8px dot', async ({
  page,
}) => {
  await mount(page, { proposal: 'Phase 2 only' })
  const button = page.getByRole('button', { name: 'Scope: Whole study' })
  await expect(button).toHaveAccessibleDescription('Proposed: Phase 2 only')
  const dot = page.locator('.mc-value-control-dot')
  const box = (await dot.boundingBox())!
  expect(box.width).toBe(8)
  expect(box.height).toBe(8)
})

test('previewing is named by the proposal and described "Proposed, was …", with the old value beneath', async ({
  page,
}) => {
  await mount(page, { proposal: 'Phase 2 only', previewing: true })
  const button = page.getByRole('button', { name: 'Scope: Phase 2 only' })
  await expect(button).toHaveAccessibleDescription('Proposed, was Whole study')
  await expect(page.locator('.mc-value-control-dot')).toHaveCount(0)
  const was = page.locator('.mc-value-control-was')
  await expect(was).toHaveText('was Whole study')
  expect(await was.evaluate((el) => getComputedStyle(el).fontSize)).toBe('11px')
})

test('previewing inside an overflow-hidden box keeps the fill and the ring within the trigger', async ({
  page,
}) => {
  const bounds = await page.evaluate(async () => {
    const { ui, h, mount } = window.harness
    await mount(
      h(
        'div',
        { style: { overflow: 'hidden', inlineSize: 'fit-content' } },
        h(ui.ValueControl, {
          name: 'Scope',
          value: 'Whole study',
          proposal: 'Phase 2 only',
          previewing: true,
          children: h('p', null, 'Pick a scope.'),
        }),
      ),
    )
    const rect = (selector: string) =>
      document.querySelector(selector)!.getBoundingClientRect()
    return {
      trigger: rect('.mc-value-control-trigger'),
      fill: rect('.mc-value-control-proposal'),
    }
  })
  // The ring's peak is 3px beyond the fill, as the keyframes draw it.
  const spread = 3
  expect(bounds.fill.left - spread).toBeGreaterThanOrEqual(bounds.trigger.left)
  expect(bounds.fill.right + spread).toBeLessThanOrEqual(bounds.trigger.right)
  expect(bounds.fill.top - spread).toBeGreaterThanOrEqual(bounds.trigger.top)
  expect(bounds.fill.bottom + spread).toBeLessThanOrEqual(bounds.trigger.bottom)
})

test('a previewing flag without a proposal shows the value alone', async ({
  page,
}) => {
  await mount(page, { previewing: true })
  await expect(
    page.getByRole('button', { name: 'Scope: Whole study' }),
  ).toBeVisible()
  await expect(page.locator('.mc-value-control-was')).toHaveCount(0)
})

test('className lands on the panel and the wrapper keeps its own class', async ({
  page,
}) => {
  await mount(page, { className: 'probe' })
  await expect(page.locator('.mc-value-control')).not.toHaveClass(/probe/)
  await trigger(page).click()
  await expect(page.locator('.mc-popover')).toHaveClass(/probe/)
  await expect(page.locator('.mc-popover')).toHaveClass(
    /mc-value-control-panel/,
  )
})

test('the panel opens on a press and on Enter, and Escape returns focus to a trigger a key opened', async ({
  page,
}) => {
  await mount(page)
  const button = trigger(page)
  await expect(button).toHaveAttribute('aria-haspopup', 'dialog')
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await button.click()
  await expect(page.getByRole('dialog', { name: 'Scope' })).toContainText(
    'Pick a scope.',
  )
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // WebKit does not focus a button on a click, so only a key press that
  // opened the panel has a focused trigger for Escape to return to.
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Scope' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button).toBeFocused()
})

test('the ring pulses once each time previewing turns on', async ({ page }) => {
  await mount(page, { proposal: 'Phase 2 only' })
  expect(await ring(page)).toEqual([])
  for (let turn = 0; turn < 2; turn++) {
    await mount(page, { proposal: 'Phase 2 only', previewing: true })
    expect(await ring(page)).toEqual(['mc-value-control-ring', '1'])
    await mount(page, { proposal: 'Phase 2 only' })
    expect(await ring(page)).toEqual([])
  }
})

test('under reduced motion the ring does not run, and nor does it under .still', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mount(page, { proposal: 'Phase 2 only', previewing: true })
  expect(await ring(page)).toEqual([])
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await mount(page, { proposal: 'Phase 2 only', previewing: true })
  expect(await ring(page)).toEqual(['mc-value-control-ring', '1'])
  await page.evaluate(() => document.documentElement.classList.add('still'))
  expect(await ring(page)).toEqual([])
})

test('the control is as wide and as tall proposed and previewing', async ({
  page,
}) => {
  const long = 'A far longer proposed value than the old one'
  const size = async (props: Props) => {
    await mount(page, props)
    const box = (await page.locator('.mc-value-control').boundingBox())!
    return [Math.round(box.width), Math.round(box.height)]
  }
  const proposed = await size({ proposal: long })
  const previewing = await size({ proposal: long, previewing: true })
  expect(previewing).toEqual(proposed)
  const short = await size({ proposal: 'No' })
  expect(await size({ proposal: 'No', previewing: true })).toEqual(short)
})

test('a long previous value is shown whole under the trigger, and the control is the same size proposed and previewing', async ({
  page,
}) => {
  const value =
    'Every phase of the study, its pilot and its follow-up visits included'
  const mountLong = (previewing: boolean) =>
    page.evaluate(
      ({ value, previewing }) => {
        const { ui, h, mount } = window.harness
        return mount(
          h(
            'main',
            { style: { inlineSize: '16rem' } },
            h(ui.ValueControl, {
              name: 'Scope',
              value,
              proposal: 'Phase 2',
              previewing,
              children: h('p', null, 'Pick a scope.'),
            }),
          ),
        )
      },
      { value, previewing },
    )
  const size = async () => {
    const box = (await page.locator('.mc-value-control').boundingBox())!
    return [Math.round(box.width), Math.round(box.height)]
  }
  await mountLong(false)
  const proposed = await size()
  await mountLong(true)
  expect(await size()).toEqual(proposed)
  const was = page.locator('.mc-value-control-was')
  await expect(was).toHaveText(`was ${value}`)
  const [overflows, text, control] = await was.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return [
      el.scrollWidth > el.clientWidth + 1 ||
        el.scrollHeight > el.clientHeight + 1,
      range.getBoundingClientRect(),
      el.closest('.mc-value-control')!.getBoundingClientRect(),
    ] as const
  })
  expect(overflows).toBe(false)
  expect(text.right).toBeLessThanOrEqual(control.right + 0.5)
  expect(text.bottom).toBeLessThanOrEqual(control.bottom + 0.5)
})

test('in light and dark, the proposed fill holds 4.5:1 for its ink and 3:1 against the ground', async ({
  page,
}) => {
  await mount(page, { proposal: 'Phase 2 only', previewing: true })
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    const proposal = page.locator('.mc-value-control-proposal')
    const [fill, ink, ground] = await drawn(proposal, [
      'background-color',
      'color',
      'var(--mc-ground)',
    ])
    expect(contrast(ink!, fill!), scheme).toBeGreaterThanOrEqual(4.5)
    expect(contrast(fill!, ground!), scheme).toBeGreaterThanOrEqual(3)
  }
})

for (const scheme of ['light', 'dark'] as const) {
  test(
    `axe finds nothing in ${scheme}, at rest, proposed, previewing and open`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      for (const props of [
        {},
        { proposal: 'Phase 2 only' },
        { proposal: 'Phase 2 only', previewing: true },
      ] as Props[]) {
        await mount(page, props)
        await page.evaluate(() => {
          document.body.style.background = 'var(--mc-ground)'
          document.body.style.color = 'var(--mc-ink)'
        })
        expect(await scan(page), JSON.stringify(props)).toEqual([])
      }
      await trigger(page).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      // axe reads the colour of a panel mid-fade as low contrast.
      await page.waitForFunction(() => document.getAnimations().length === 0)
      expect(await scan(page), 'open').toEqual([])
    },
  )
}

test('its panel is 320 to 480px wide,', async ({ page }) => {
  await mount(page)
  await trigger(page).click()
  const panel = page.locator('.mc-popover')
  await expect(panel).toBeVisible()
  await landed(page)
  const { width } = (await panel.boundingBox())!
  expect(width).toBeGreaterThanOrEqual(319.5)
  expect(width).toBeLessThanOrEqual(480.5)
})
