import { expect, type Locator } from '@playwright/test'

/** A float reads the three float tokens: asserts that `locator`'s background,
 *  its border colour on every side that draws one, and its box-shadow compute
 *  to what `--mc-float-fill`, `--mc-float-line` and `--mc-float-shadow` compute
 *  to in the same colour scheme. */
export async function expectFloats(locator: Locator) {
  await expect(locator).toBeVisible()
  const { got, want } = await locator.evaluate((el) => {
    const read = (node: Element) => {
      const cs = getComputedStyle(node)
      const sides = ['top', 'right', 'bottom', 'left'] as const
      return {
        background: cs.backgroundColor,
        borders: sides
          .filter((s) => parseFloat(cs.getPropertyValue(`border-${s}-width`)))
          .map((s) => cs.getPropertyValue(`border-${s}-color`)),
        shadow: cs.boxShadow,
      }
    }
    const probe = document.createElement('div')
    probe.style.cssText =
      'position:fixed;visibility:hidden;border:1px solid;' +
      'background-color:var(--mc-float-fill);' +
      'border-color:var(--mc-float-line);' +
      'box-shadow:var(--mc-float-shadow)'
    probe.style.colorScheme = getComputedStyle(el).colorScheme
    document.body.append(probe)
    const want = read(probe)
    probe.remove()
    return { got: read(el), want }
  })
  expect(got.background).toBe(want.background)
  expect(got.borders.length).toBeGreaterThan(0)
  for (const colour of got.borders) expect(colour).toBe(want.borders[0])
  expect(got.shadow).toBe(want.shadow)
  expect(want.shadow).not.toBe('none')
}
