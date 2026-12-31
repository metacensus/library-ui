import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page } from '@playwright/test'
import { runsAxe } from '../review-desk'
import { landed } from './motion'

type Rgb = readonly [number, number, number]

export type ChoiceState = 'unchecked' | 'checked' | 'indeterminate' | 'invalid'

/** The tolerance, per channel, of a pixel against a token: the edge of a
 *  curve or a half-pixel border blends with its neighbour. */
const TOLERANCE = 16

/** Asserts that the native input `locator` is drawn by the library in `scheme`,
 *  its screenshot's pixels against the tokens. The pixels catch a scheme that
 *  did not take; the other-scheme probe only shows the token differs. */
export async function expectDrawnChoice(
  locator: Locator,
  state: ChoiceState,
  scheme: 'light' | 'dark',
) {
  await locator.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  // Neither the pointer's hover, a focus ring nor a transition under way is
  // the state.
  await locator.page().mouse.move(0, 0)
  await locator.evaluate((el) => (el as HTMLElement).blur())
  await locator.evaluate(async (el) => {
    // A frame lets a change start its transitions before they are awaited.
    await new Promise((resolve) => requestAnimationFrame(resolve))
    await Promise.all(
      el.getAnimations({ subtree: true }).map((a) => a.finished),
    )
  })
  const tokens = await locator.evaluate((el, scheme) => {
    // A colour as `rgb()`, however the engine writes a mixed one.
    const context = document.createElement('canvas').getContext('2d', {
      willReadFrequently: true,
    })!
    const rgb = (colour: string) => {
      context.fillStyle = colour
      context.fillRect(0, 0, 1, 1)
      const [r, g, b] = context.getImageData(0, 0, 1, 1).data
      return `rgb(${r}, ${g}, ${b})`
    }
    const read = (colorScheme: string, names: string[]) => {
      const probe = document.createElement('div')
      probe.style.cssText = 'position:fixed;visibility:hidden'
      probe.style.colorScheme = colorScheme
      document.body.append(probe)
      const colours = names.map((name) => {
        probe.style.backgroundColor = `var(--mc-${name})`
        return rgb(getComputedStyle(probe).backgroundColor)
      })
      probe.remove()
      return colours
    }
    const names = [
      'ground',
      'fill-check',
      'ink-on-fill',
      'alert-ink',
      'line-input',
    ]
    const cs = getComputedStyle(el)
    const input = el as HTMLInputElement
    return {
      type: input.type,
      appearance: cs.appearance,
      width: input.getBoundingClientRect().width,
      height: input.getBoundingClientRect().height,
      rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
      borderColor: rgb(cs.borderTopColor),
      want: read(scheme, names),
      other: read(scheme === 'dark' ? 'light' : 'dark', names),
    }
  }, scheme)
  const [ground, check, onFill, alert, line] = tokens.want as [
    string,
    string,
    string,
    string,
    string,
  ]
  expect(tokens.other[1]).not.toBe(check)
  expect(tokens.appearance).toBe('none')
  expect(tokens.width).toBeCloseTo(1.125 * tokens.rem, 1)
  expect(tokens.height).toBeCloseTo(1.125 * tokens.rem, 1)
  if (state === 'invalid') expect(tokens.borderColor).toBe(alert)

  // The input and a margin of the page around it, so the first row that is
  // not the page's is the input's own edge, whatever the pixel grid.
  const pad = 3
  const box = (await locator.boundingBox())!
  const png = (
    await locator.page().screenshot({
      animations: 'disabled',
      clip: {
        x: box.x - pad,
        y: box.y - pad,
        width: box.width + 2 * pad,
        height: box.height + 2 * pad,
      },
    })
  ).toString('base64')
  const { column, page } = await locator.page().evaluate(async (png) => {
    const img = new Image()
    img.src = `data:image/png;base64,${png}`
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    const x = Math.floor(img.width / 2)
    const px = (x: number, y: number): Rgb => {
      const d = ctx.getImageData(x, y, 1, 1).data
      return [d[0]!, d[1]!, d[2]!]
    }
    return {
      column: Array.from({ length: img.height }, (_, y) => px(x, y)),
      page: Array.from({ length: img.height }, (_, y) => px(0, y)),
    }
  }, png)

  const rgb = (css: string): Rgb => {
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(css)!
    return [Number(m[1]), Number(m[2]), Number(m[3])]
  }
  const differs = (a: Rgb, b: Rgb) =>
    [0, 1, 2].some((i) => Math.abs(a[i]! - b[i]!) > TOLERANCE)
  const near = (
    got: Rgb,
    want: string,
    what: string,
    tolerance = TOLERANCE,
  ) => {
    const w = rgb(want)
    for (const i of [0, 1, 2])
      expect(
        Math.abs(got[i]! - w[i]!),
        `${what}: ${got} is not ${want}`,
      ).toBeLessThanOrEqual(tolerance)
  }
  // The border's row, from just above the input, where a neighbour's edge may
  // be. The centre is the middle row or one beside it, as a 1px bar or tick
  // is either; the ring, a row or two inside the border, as engines round it.
  const top = column.findIndex((px, y) => y >= pad - 1 && differs(px, page[y]!))
  expect(top, 'the input is drawn').toBeGreaterThanOrEqual(0)
  const scale = column.length / (box.height + 2 * pad)
  const middle = top + Math.round((box.height * scale) / 2)
  const centre = column.slice(middle - 1, middle + 2)
  const nearAny = (rows: Rgb[], want: string, what: string) => {
    const w = rgb(want)
    expect(
      rows.some((px) => !differs(px, w)),
      `${what}: ${rows.join(' | ')} holds no ${want}`,
    ).toBe(true)
  }
  const edge = column[top + 1]!
  if (state === 'unchecked') {
    near(column[middle]!, ground, 'an unchecked centre')
    near(column[top]!, line, 'an unchecked border')
  } else if (state === 'invalid') {
    near(column[middle]!, ground, 'an invalid centre')
    // A round radio's 1.5px border at its top is a curve, so Chromium blends
    // it a little further with the ground than a box's.
    near(
      column[top]!,
      alert,
      'an invalid border',
      tokens.type === 'radio' ? 2 * TOLERANCE : TOLERANCE,
    )
  } else if (state === 'indeterminate') {
    nearAny(centre, onFill, 'the bar')
    near(edge, check, 'an indeterminate edge')
    near(column[top + 3]!, check, 'above the bar')
  } else if (tokens.type === 'radio') {
    near(column[middle]!, check, 'a picked radio’s dot')
    nearAny(column.slice(top + 2, top + 5), ground, 'the ring')
    near(column[top]!, check, 'a picked radio’s border')
  } else {
    nearAny(centre, onFill, 'a checked box’s tick')
    near(edge, check, 'a checked box’s edge')
  }
}

export async function expectChoiceOnFirstLine(locator: Locator) {
  const { input, line } = await locator.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const range = document.createRange()
    const text = document.createTreeWalker(
      el.closest('label')!,
      NodeFilter.SHOW_TEXT,
    )
    let node: Node | null
    while ((node = text.nextNode())) if (node.textContent?.trim()) break
    range.selectNodeContents(node!)
    const first = range.getClientRects()[0]!
    return {
      input: box.y + box.height / 2,
      line: first.y + first.height / 2,
    }
  })
  expect(Math.abs(input - line)).toBeLessThanOrEqual(1)
}

/** What the Choice family's shared specs need of a group: how to mount it and
 *  what its options are called. */
export type ChoiceHarness = {
  /** Mounts the group with `props` laid over its own, its `onChange` logged to
   *  `window.calls`, and resolves once React commits it. */
  mount: (page: Page, props: object) => Promise<unknown>
  /** The same group inside a `Field` whose error is `error`. */
  mountInField: (page: Page, error: string) => Promise<unknown>
  /** What `onChange` was called with, as `[value]` each, in order; by default
   *  `window.calls`. */
  changes?: (page: Page) => Promise<unknown[][]>
  /** The group's accessible name. */
  group: string
  /** An option, by the name its radio has and the value it reports. */
  option: { name: string; value: string }
  /** What each shows besides: a state's name and the props that set it. */
  states: readonly (readonly [string, object])[]
}

const radio = (page: Page, name: string) => page.getByRole('radio', { name })

/** Asserts that a group with `value` null checks nothing, reports a click
 *  without checking, and that one with `value` undefined checks a click. */
export async function expectNullAndUndefinedValue(
  page: Page,
  { mount, option, changes }: ChoiceHarness,
) {
  await mount(page, { value: null })
  await expect(page.locator('input:checked')).toHaveCount(0)
  await page.getByText(option.name, { exact: true }).click()
  expect(await (changes?.(page) ?? page.evaluate(() => window.calls))).toEqual([
    [option.value],
  ])
  await expect(page.locator('input:checked')).toHaveCount(0)
  await mount(page, { value: undefined })
  await page.getByText(option.name, { exact: true }).click()
  await expect(radio(page, option.name)).toBeChecked()
}

/** Asserts that axe, where it runs, finds no WCAG 2.2 A or AA violation in
 *  light and dark in each of the group's states, and, where it can, inside an
 *  invalid Field. */
export async function expectChoiceAxe(page: Page, harness: ChoiceHarness) {
  const clean = async (state: string) => {
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      // A control's own state turns its ink over a press, a scheme too.
      await landed(page)
      if (runsAxe(page))
        expect(
          (await new AxeBuilder({ page }).analyze()).violations,
          `${state}, ${scheme}`,
        ).toEqual([])
    }
  }
  for (const [state, props] of harness.states) {
    await harness.mount(page, props)
    await clean(state)
  }
  await harness.mountInField(page, 'Pick one')
  await expect(
    page.getByRole('group', { name: harness.group }),
  ).toHaveAccessibleDescription('Pick one')
  await clean('invalid')
}
