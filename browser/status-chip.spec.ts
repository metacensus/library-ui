import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { runsAxe } from './review-desk'
import { expectSaidInWords } from './rules/words'

/** Compile-only: the words are required, and they alone name the chip. */
export function typeChecks(ui: typeof window.harness.ui) {
  // @ts-expect-error a StatusChip without children says nothing
  ui.StatusChip({ tone: 'positive' })
  // @ts-expect-error a name other than the words
  ui.StatusChip({ tone: 'positive', children: 'Done', 'aria-label': 'x' })
}

const tones = ['positive', 'progress', 'caution', 'problem', 'neutral'] as const

for (const tone of tones)
  for (const scheme of ['light', 'dark'] as const) {
    test(`a ${tone} status chip says its words and has no accessibility violations in ${scheme}`, async ({
      page,
    }) => {
      await page.goto('/')
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate((tone) => {
        const { ui, h, mount } = window.harness
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'StatusChip'),
            h(ui.StatusChip, { tone, id: 'chip', children: `State ${tone}` }),
          ),
        )
      }, tone)
      const chip = page.locator('#chip')
      await expect(chip).toBeVisible()
      await expectSaidInWords(chip, `State ${tone}`)
      await expect(chip.locator('svg')).toHaveAttribute('aria-hidden', 'true')
      if (runsAxe(page))
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        )
    })
  }

test('under forced colours the glyph and border compute a visible colour', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'forced colours are emulated in Chromium',
  )
  await page.goto('/')
  await page.emulateMedia({ forcedColors: 'active' })
  await page.evaluate((tones) => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        ...tones.map((tone) =>
          h(ui.StatusChip, { tone, id: tone, children: `State ${tone}` }),
        ),
      ),
    )
  }, tones)
  for (const tone of tones) {
    const { glyph, border, canvas } = await page
      .locator(`#${tone}`)
      .evaluate((el) => ({
        glyph: getComputedStyle(el.querySelector('svg')!).stroke,
        border: getComputedStyle(el).borderTopColor,
        canvas: getComputedStyle(el).backgroundColor,
      }))
    for (const colour of [glyph, border]) {
      expect(colour, tone).not.toBe('none')
      expect(colour, tone).not.toMatch(/^rgba\(.*,\s*0\)$/)
      expect(colour, tone).not.toBe(canvas)
    }
  }
})
