import { expect, type Locator } from '@playwright/test'

/** Focuses `control` as a keyboard does: every engine draws `:focus-visible`
 *  for a `focus` with `focusVisible`, where a key pressed before a plain
 *  `focus` sets it in Chromium alone. */
export const focusByKeyboard = (control: Locator) =>
  control.evaluate((el: HTMLElement) => el.focus({ focusVisible: true }))

/** Focuses `control` as a keyboard would, after a key press and with
 *  `focusVisible`, which every engine reads as keyboard focus between them,
 *  and asserts that it draws the library's ring, solid at `--mc-focus-width`,
 *  whose box lies inside the client box of its nearest ancestor matching
 *  `scroller`, the part of it that scrolls and clips. */
export async function expectRingInside(control: Locator, scroller: string) {
  await control.page().keyboard.press('Shift')
  await focusByKeyboard(control)
  await expect(control).toBeFocused()
  const got = await control.evaluate((el, scroller) => {
    const r = el.getBoundingClientRect()
    const c = getComputedStyle(el)
    const width = parseFloat(c.outlineWidth)
    const out = width + parseFloat(c.outlineOffset)
    const s = el.closest(scroller)!
    const v = s.getBoundingClientRect()
    const x = v.left + s.clientLeft
    const y = v.top + s.clientTop
    return {
      style: c.outlineStyle,
      width,
      token: parseFloat(c.getPropertyValue('--mc-focus-width')),
      left: r.left - out - x,
      top: r.top - out - y,
      right: x + s.clientWidth - (r.right + out),
      bottom: y + s.clientHeight - (r.bottom + out),
    }
  }, scroller)
  expect(got.token, '--mc-focus-width').toBeGreaterThan(0)
  expect(got.style, "draws the library's ring").toBe('solid')
  expect(got.width, "draws the library's ring").toBe(got.token)
  for (const side of ['left', 'top', 'right', 'bottom'] as const)
    expect(got[side], side).toBeGreaterThanOrEqual(0)
}
