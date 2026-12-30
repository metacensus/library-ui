import { expect, type Locator } from '@playwright/test'

/** Asserts that `box` pads its sides about twice its top and bottom, the
 *  `ux` skill's default for a control or container (visual § Space and
 *  depth), and returns its side padding in px. */
export async function expectWidePadding(box: Locator) {
  const pad = await box.evaluate((el) => {
    const c = getComputedStyle(el)
    return [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].map(
      parseFloat,
    )
  })
  const [top, right, bottom, left] = pad as [number, number, number, number]
  expect(top, 'top and bottom alike').toBe(bottom)
  expect(left, 'left and right alike').toBe(right)
  expect(left / top, 'sides about twice the top').toBeGreaterThanOrEqual(1.5)
  expect(left / top, 'sides about twice the top').toBeLessThanOrEqual(2)
  return left
}
