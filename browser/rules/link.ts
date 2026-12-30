import { expect, type Locator } from '@playwright/test'

/** Asserts that `link` is drawn as Prose draws a link: in `--mc-ink-accent`,
 *  underlined at Prose's thickness and offset. */
export async function expectProseLink(link: Locator) {
  const got = await link.evaluate((el) => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--mc-ink-accent)'
    el.append(probe)
    const accent = getComputedStyle(probe).color
    probe.remove()
    const c = getComputedStyle(el)
    const em = parseFloat(c.fontSize)
    return {
      accent,
      color: c.color,
      line: c.textDecorationLine,
      thickness: parseFloat(c.textDecorationThickness),
      expectedThickness: Math.max(1, 0.08 * em),
      offset: parseFloat(c.textUnderlineOffset),
      expectedOffset: 0.2 * em,
    }
  })
  expect(got.color, 'in the accent ink').toBe(got.accent)
  expect(got.line).toBe('underline')
  expect(got.thickness).toBeCloseTo(got.expectedThickness, 1)
  expect(got.offset).toBeCloseTo(got.expectedOffset, 1)
}
