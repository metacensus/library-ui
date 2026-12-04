import { expect, type Locator } from '@playwright/test'

type Rgb = readonly [number, number, number]

/** What a native checkbox or radio is drawn as. */
export type ChoiceState = 'unchecked' | 'checked' | 'indeterminate' | 'invalid'

/** The tolerance, per channel, of a pixel against a token: the edge of a
 *  curve or a half-pixel border blends with its neighbour. */
const TOLERANCE = 16

/** A drawn choice, as the library draws it in every engine: asserts that the
 *  native input `locator` is 1.125rem square with `appearance: none`, and that
 *  its pixels, read back from a screenshot, are the tokens' in `scheme`. A
 *  checked box has `--mc-ink-on-fill` at its centre and `--mc-fill-check` at
 *  its edge; a picked radio has a `--mc-fill-check` dot ringed by
 *  `--mc-ground`; an indeterminate box shows a bar across its centre; an
 *  invalid one borders in `--mc-alert-ink`. `unchecked` is the ground, edged
 *  by `--mc-line-input`. The spec sets the input's state and `scheme`, which a
 *  probe in the other scheme must disagree with, so one that did not take
 *  cannot pass. */
export async function expectDrawnChoice(
  locator: Locator,
  state: ChoiceState,
  scheme: 'light' | 'dark',
) {
  await locator.scrollIntoViewIfNeeded()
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
    const read = (colorScheme: string, names: string[]) => {
      const probe = document.createElement('div')
      probe.style.cssText = 'position:fixed;visibility:hidden'
      probe.style.colorScheme = colorScheme
      document.body.append(probe)
      const colours = names.map((name) => {
        probe.style.backgroundColor = `var(--mc-${name})`
        return getComputedStyle(probe).backgroundColor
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
      borderColor: cs.borderTopColor,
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
  expect(tokens.other[1], 'the scheme took').not.toBe(check)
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
  const near = (got: Rgb, want: string, what: string) => {
    const w = rgb(want)
    for (const i of [0, 1, 2])
      expect(
        Math.abs(got[i]! - w[i]!),
        `${what}: ${got} is not ${want}`,
      ).toBeLessThanOrEqual(TOLERANCE)
  }
  // The border's row, from just above the input, where a neighbour's edge may
  // be. The centre is the middle row or one beside it, as a 1px bar or tick
  // is either; the ring, a row or two inside the border, as engines round it.
  const top = column.findIndex((px, y) => y >= pad - 1 && differs(px, page[y]!))
  expect(top, 'the input is drawn').toBeGreaterThanOrEqual(0)
  const middle = Math.floor(column.length / 2)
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
    near(column[top]!, alert, 'an invalid border')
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

/** A choice sits on its label's first line: asserts that the centre of the
 *  native input `locator` is within 1px of the centre of the first line of its
 *  label's text. */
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
