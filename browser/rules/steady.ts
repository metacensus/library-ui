import { expect, type Locator } from '@playwright/test'

const widths = (locator: Locator) =>
  locator.evaluateAll((els) =>
    els.map((el) => el.getBoundingClientRect().width),
  )

/** The steady-width rule: a label that turns bold keeps its width. Measures
 *  every element `locator` matches, runs `select` (the click, the keypress or
 *  the move of the current link that turns a label bold or regular), and fails
 *  if any element's width moved. Any element's spec can call it, in every
 *  engine. */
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
