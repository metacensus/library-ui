import { expect, type Locator } from '@playwright/test'

/** Resolves once every face the locator's layout asks for has loaded: a face
 *  loads when text first uses it, and until it has the browser draws that
 *  weight from the regular face, which keeps the regular widths. */
const settled = (locator: Locator) =>
  locator.evaluateAll(async (els) => {
    while (true) {
      els.forEach((el) => el.getBoundingClientRect())
      if (document.fonts.status === 'loaded') return
      await document.fonts.ready
    }
  })

const widths = async (locator: Locator) => {
  await settled(locator)
  return locator.evaluateAll((els) =>
    els.map((el) => el.getBoundingClientRect().width),
  )
}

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
