import { expect, type Locator } from '@playwright/test'

/** Focuses `control` by keyboard and asserts that its focus ring box lies
 *  inside the client box of its nearest ancestor matching `scroller`, the part
 *  of it that scrolls and clips. */
export async function expectRingInside(control: Locator, scroller: string) {
  await control.page().keyboard.press('Shift')
  await control.focus()
  await expect(control).toBeFocused()
  const got = await control.evaluate((el, scroller) => {
    const r = el.getBoundingClientRect()
    const c = getComputedStyle(el)
    const out = parseFloat(c.outlineWidth) + parseFloat(c.outlineOffset)
    const s = el.closest(scroller)!
    const v = s.getBoundingClientRect()
    const x = v.left + s.clientLeft
    const y = v.top + s.clientTop
    return {
      out,
      left: r.left - out - x,
      top: r.top - out - y,
      right: x + s.clientWidth - (r.right + out),
      bottom: y + s.clientHeight - (r.bottom + out),
    }
  }, scroller)
  expect(got.out, 'has a ring').toBeGreaterThan(0)
  for (const side of ['left', 'top', 'right', 'bottom'] as const)
    expect(got[side], side).toBeGreaterThanOrEqual(0)
}
