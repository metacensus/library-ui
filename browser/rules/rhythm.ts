import { expect, type Locator } from '@playwright/test'

type Box = { top: number; right: number; bottom: number; left: number }

const box = (locator: Locator): Promise<Box> =>
  locator.evaluate((el) => {
    const { top, right, bottom, left } = el.getBoundingClientRect()
    return { top, right, bottom, left }
  })

/** The space between two boxes: the wider of their gaps across and down. */
const gap = (a: Box, b: Box) =>
  Math.max(
    b.top - a.bottom,
    a.top - b.bottom,
    b.left - a.right,
    a.left - b.right,
  )

/** Asserts that `heading` has 1.5 to 3 times as much space above it as below,
 *  measured from its box to its siblings', so it binds to the section it
 *  introduces (`ux` visual § Type). */
export async function expectHeadingSpace(heading: Locator) {
  const [above, below] = await heading.evaluate((el) => {
    const rect = (node: Element | null) => {
      if (!node) throw new Error('the heading needs a sibling on each side')
      return node.getBoundingClientRect()
    }
    const own = el.getBoundingClientRect()
    return [
      own.top - rect(el.previousElementSibling).bottom,
      rect(el.nextElementSibling).top - own.bottom,
    ]
  })
  expect(below, 'space below the heading').toBeGreaterThan(0)
  expect(above / below, 'space above over below').toBeGreaterThanOrEqual(1.5)
  expect(above / below, 'space above over below').toBeLessThanOrEqual(3)
}

/** Asserts that `lower` sits under `upper` at most a quarter of the smaller
 *  text's line height apart, so the pair's own leading spaces it (`ux`
 *  visual § Type). */
export async function expectStacked(upper: Locator, lower: Locator) {
  const lineHeight = (l: Locator) =>
    l.evaluate((el) => {
      const c = getComputedStyle(el)
      return { size: parseFloat(c.fontSize), line: parseFloat(c.lineHeight) }
    })
  const [a, b] = await Promise.all([lineHeight(upper), lineHeight(lower)])
  const smaller = a.size <= b.size ? a : b
  const apart = (await box(lower)).top - (await box(upper)).bottom
  expect(apart, 'lower sits below upper').toBeGreaterThanOrEqual(-0.5)
  expect(apart, 'a quarter of the smaller line').toBeLessThanOrEqual(
    smaller.line / 4,
  )
}

/** Asserts that the gap between groups, `between`'s pair, is at least 1.5
 *  times the gap within one, `within`'s pair (`ux` laws § Law of proximity). */
export async function expectProximity(
  within: [Locator, Locator],
  between: [Locator, Locator],
) {
  const apart = async ([a, b]: [Locator, Locator]) =>
    gap(await box(a), await box(b))
  const [inside, across] = [await apart(within), await apart(between)]
  expect(across, 'between over within').toBeGreaterThanOrEqual(inside * 1.5)
}
