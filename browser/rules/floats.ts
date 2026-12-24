import { expect, type Locator } from '@playwright/test'

/** A float reads the float tokens: asserts that `locator`'s background, its
 *  border colour on every side that draws one, and its box-shadow compute to
 *  what `--mc-float-fill`, `--mc-float-line` and `--mc-shadow-<elevation>`
 *  compute to in `scheme`. A probe in the other scheme must compute another
 *  fill, so a test whose scheme did not take cannot pass. */
export async function expectFloats(
  locator: Locator,
  scheme: 'light' | 'dark',
  elevation: 'float' | 'modal' | 'lift' = 'float',
) {
  await expect(locator).toBeVisible()
  const { got, want, other } = await locator.evaluate(
    (el, [scheme, elevation]) => {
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
      const probe = (colorScheme: string) => {
        const node = document.createElement('div')
        node.style.cssText =
          'position:fixed;visibility:hidden;border:1px solid;' +
          'background-color:var(--mc-float-fill);' +
          'border-color:var(--mc-float-line);' +
          `box-shadow:var(--mc-shadow-${elevation})`
        node.style.colorScheme = colorScheme
        document.body.append(node)
        const tokens = read(node)
        node.remove()
        return tokens
      }
      return {
        got: read(el),
        want: probe(scheme),
        other: probe(scheme === 'dark' ? 'light' : 'dark'),
      }
    },
    [scheme, elevation] as const,
  )
  expect(other.background).not.toBe(want.background)
  expect(got.background).toBe(want.background)
  expect(got.borders.length).toBeGreaterThan(0)
  for (const colour of got.borders) expect(colour).toBe(want.borders[0])
  expect(got.shadow).toBe(want.shadow)
  expect(want.shadow).not.toBe('none')
}
