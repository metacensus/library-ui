import { expect, type Locator } from '@playwright/test'

/** The `ux` skill's leadings (visual § Type), as tokens.css holds them. */
export const LEADING = { body: 1.5, heading: 1.2, display: 1.1 } as const

/** Asserts that every element `text` matches is set at `leading`, its line
 *  height over its font size. */
export async function expectLeading(
  text: Locator,
  leading: keyof typeof LEADING,
) {
  const got = await text.evaluateAll((els) =>
    els.map((el) => {
      const c = getComputedStyle(el)
      return parseFloat(c.lineHeight) / parseFloat(c.fontSize)
    }),
  )
  expect(got.length, 'matches some text').toBeGreaterThan(0)
  for (const ratio of got)
    expect(ratio, leading).toBeCloseTo(LEADING[leading], 2)
}
