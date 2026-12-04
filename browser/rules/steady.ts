import { expect, type Locator } from '@playwright/test'

const widths = (locator: Locator) =>
  locator.evaluateAll((els) =>
    els.map((el) => el.getBoundingClientRect().width),
  )

/** Fails if any element `locator` matches changes width across `select`. */
export async function expectSteadyWidth(
  locator: Locator,
  select: () => Promise<unknown>,
) {
  const before = await widths(locator)
  expect(before.length, 'the locator matches no element').toBeGreaterThan(0)
  await select()
  const after = await widths(locator)
  expect(after).toHaveLength(before.length)
  after.forEach((width, i) =>
    expect(width, `element ${i}`).toBeCloseTo(before[i]!, 2),
  )
}
