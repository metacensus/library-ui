import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './shared'
import { clipped } from './rules/clip'
import { contrast, drawn } from './rules/contrast'
import { expectFadeOnly, hold, landed, release, stops } from './rules/motion'
import { expectSaidInWords } from './rules/words'

const steps = ['Find the paper', 'Read it', 'Extract claims', 'Review', 'Done']
const long =
  'Extract every claim the paper makes, with its figures and its caveats, and check each one against the source it cites before review'

const mount = (page: Page, current: number) =>
  page.evaluate(
    ({ steps, current }) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Task'),
          h('a', { href: '#' }, 'Before'),
          h(ui.Stepper, { label: 'Task 4’s progress', steps, current }),
          h('a', { href: '#' }, 'After'),
        ),
      )
    },
    { steps, current },
  )

/** Mounts the bar alone over `labels`, the second current, in `dir`. */
const mountSteps = (page: Page, labels: string[], dir: 'ltr' | 'rtl') =>
  page.evaluate(
    ({ labels, dir }) => {
      document.documentElement.dir = dir
      const { ui, h, mount } = window.harness
      return mount(
        h(ui.Stepper, {
          label: 'Task 4’s progress',
          steps: labels,
          current: 1,
        }),
      )
    },
    { labels, dir },
  )

const list = (page: Page) =>
  page.getByRole('list', { name: 'Task 4’s progress' })
const item = (page: Page, i: number) => list(page).getByRole('listitem').nth(i)

test('each step says its state in words, the current one is aria-current, and every step reads done at the count', async ({
  page,
}) => {
  await mount(page, 2)
  await expectSaidInWords(item(page, 0), ['done', steps[0]!])
  await expectSaidInWords(item(page, 1), ['done', steps[1]!])
  await expectSaidInWords(item(page, 2), ['current', steps[2]!])
  await expectSaidInWords(item(page, 3), ['to do', steps[3]!])
  await expect(page.locator('[aria-current="step"]')).toHaveCount(1)
  await expect(item(page, 2)).toHaveAttribute('aria-current', 'step')
  await expect(expectSaidInWords(item(page, 3), 'done')).rejects.toThrow(
    /said in words/,
  )
  await mount(page, steps.length)
  for (let i = 0; i < steps.length; i++)
    await expectSaidInWords(item(page, i), ['done', steps[i]!])
  await expect(page.locator('[aria-current]')).toHaveCount(0)
})

test('no step is a Tab stop, a link or a button, and a click on one does nothing', async ({
  page,
  browserName,
}) => {
  await mount(page, 1)
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab)
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  await expect(list(page).getByRole('link')).toHaveCount(0)
  await expect(list(page).getByRole('button')).toHaveCount(0)
  expect(
    await list(page).evaluate(
      (ol) => ol.querySelectorAll('[tabindex], a, button').length,
    ),
  ).toBe(0)
})

test('a done step draws the tick, the others their number', async ({
  page,
}) => {
  await mount(page, 2)
  await expect(item(page, 0).locator('svg')).toHaveAttribute(
    'aria-hidden',
    'true',
  )
  await expect(item(page, 1).locator('svg')).toHaveCount(1)
  for (const i of [2, 3, 4]) {
    await expect(item(page, i).locator('svg')).toHaveCount(0)
    await expect(item(page, i).locator('.mc-stepper-mark')).toHaveText(
      String(i + 1),
    )
  }
})

test('advancing swaps the step just done from its number to the check, by a fade alone under each stop', async ({
  page,
}) => {
  await mount(page, 1)
  await landed(page)
  await hold(page)
  await mount(page, 2)
  const mark = (i: number) => item(page, i).locator('.mc-stepper-mark')
  expect(
    await mark(1).evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBeGreaterThan(0)
  await release(page)
  await stops(page, async (stop) => {
    const current = stop === 'still' ? 3 : 4
    await landed(page)
    await hold(page)
    await mount(page, current)
    await expectFadeOnly(mark(current - 1))
    await release(page)
  })
})

test('completing staggers the fills by their place, and under each stop changes colour alone', async ({
  page,
}) => {
  const complete = async () => {
    await mount(page, steps.length - 1)
    await landed(page)
    await hold(page)
    await mount(page, steps.length)
  }
  await complete()
  const delays = await list(page)
    .getByRole('listitem')
    .evaluateAll((els) =>
      els.map((el) => parseFloat(getComputedStyle(el).transitionDelay)),
    )
  expect(delays[0]).toBe(0)
  for (let i = 1; i < delays.length; i++)
    expect(delays[i]).toBeGreaterThan(delays[i - 1]!)
  await release(page)
  await stops(page, async () => {
    await complete()
    await expectFadeOnly(list(page))
    await release(page)
  })
})

const colours = async (page: Page, i: number) => {
  const [fill, ink] = await drawn(item(page, i), ['background-color', 'color'])
  return { fill: fill!, ink: ink! }
}

test('in light and dark, words hold 4.5:1 on each fill, current 3:1 against the others, and done 1.3:1 against to-do', async ({
  page,
}) => {
  await mount(page, 1)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await landed(page)
    const [done, current, todo] = await Promise.all(
      [0, 1, 2].map((i) => colours(page, i)),
    )
    for (const [name, step] of [
      ['done', done!],
      ['current', current!],
      ['to do', todo!],
    ] as const)
      expect(
        contrast(step.ink, step.fill),
        `${name} words, ${scheme}`,
      ).toBeGreaterThanOrEqual(4.5)
    expect(
      contrast(current!.fill, done!.fill),
      `current on done, ${scheme}`,
    ).toBeGreaterThanOrEqual(3)
    expect(
      contrast(current!.fill, todo!.fill),
      `current on to do, ${scheme}`,
    ).toBeGreaterThanOrEqual(3)
    expect(
      contrast(done!.fill, todo!.fill),
      `done on to do, ${scheme}`,
    ).toBeGreaterThanOrEqual(1.3)
  }
})

test('wide, every label shows; below 30rem only the current one does, and the rest read but are hidden', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 800 })
  await mount(page, 1)
  const label = (i: number) => item(page, i).locator('.mc-stepper-label')
  const width = async (i: number) => (await label(i).boundingBox())!.width
  for (let i = 0; i < steps.length; i++)
    expect(await width(i), `label ${i} wide`).toBeGreaterThan(20)

  await page.setViewportSize({ width: 375, height: 800 })
  await mount(page, 1)
  expect(await width(1)).toBeGreaterThan(20)
  for (const i of [0, 2, 3, 4]) {
    expect(await width(i), `label ${i} narrow`).toBeLessThanOrEqual(1)
    await expectSaidInWords(item(page, i), [steps[i]!])
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})

test('wide and below 30rem, a long label is shown whole, wrapping onto lines its step grows to hold', async ({
  page,
}) => {
  for (const width of [1000, 375]) {
    await page.setViewportSize({ width, height: 800 })
    await mountSteps(page, [steps[0]!, long, ...steps.slice(2)], 'ltr')
    const label = item(page, 1).locator('.mc-stepper-label')
    expect(await clipped(label), `${width}px`).toBe(false)
    const [lines, step, text] = await item(page, 1).evaluate((el) => {
      const range = document.createRange()
      range.selectNodeContents(el.querySelector('.mc-stepper-label')!)
      const tops = [...range.getClientRects()].map((r) => Math.round(r.top))
      return [
        new Set(tops).size,
        el.getBoundingClientRect(),
        range.getBoundingClientRect(),
      ] as const
    })
    expect(lines, `${width}px`).toBeGreaterThanOrEqual(2)
    expect(text.top, `${width}px`).toBeGreaterThanOrEqual(step.top)
    expect(text.bottom, `${width}px`).toBeLessThanOrEqual(step.bottom)
    expect(text.right, `${width}px`).toBeLessThanOrEqual(step.right)
    expect(step.right, `${width}px`).toBeLessThanOrEqual(width)
  }
})

/** A step's box, where its point is, the mark's centre, and the centre of its
 *  label's first line, each from the viewport's top. */
const shape = (page: Page, i: number) =>
  item(page, i).evaluate((el) => {
    const step = el.getBoundingClientRect()
    const mark = el.querySelector('.mc-stepper-mark')!.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(el.querySelector('.mc-stepper-label')!)
    const line = range.getClientRects()[0]
    const rtl = getComputedStyle(el).direction === 'rtl'
    return {
      top: step.top,
      bottom: step.bottom,
      height: step.height,
      /** The inline end, the physical edge its point is on, and the sign of a
       *  move from it into the step. */
      end: rtl ? step.left : step.right,
      inward: rtl ? 1 : -1,
      mark: mark.top + mark.height / 2,
      line: line ? line.top + line.height / 2 : undefined,
    }
  })

/** Whether each point hits step `i`, its `clip-path` clipping the hits. */
const hits = (page: Page, i: number, points: [number, number][]) =>
  item(page, i).evaluate(
    (el, points) =>
      points.map(([x, y]) => el.contains(document.elementFromPoint(x, y))),
    points,
  )

for (const dir of ['ltr', 'rtl'] as const)
  for (const width of [1000, 375])
    test(`in ${dir} at ${width}px, a wrapped step keeps every mark and point at its label's first line, and below the head its edge runs straight`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await mountSteps(page, [steps[0]!, long, ...steps.slice(2)], dir)
      const wrapped = await shape(page, 1)
      const neighbour = await shape(page, 0)
      expect(Math.abs(wrapped.mark - wrapped.line!)).toBeLessThanOrEqual(1)
      expect(Math.abs(neighbour.mark - wrapped.mark)).toBeLessThanOrEqual(1)

      const last = await shape(page, steps.length - 1)
      const apex = last.mark
      const head = 2 * (apex - last.top)
      const point = await item(page, steps.length - 1).evaluate((el) => {
        const probe = document.createElement('i')
        probe.style.cssText =
          'position: absolute; inline-size: var(--mc-stepper-point)'
        el.append(probe)
        const depth = probe.getBoundingClientRect().width
        probe.remove()
        return depth
      })
      const low = last.bottom - 2
      expect(low).toBeGreaterThan(last.top + head)
      const edge = last.end + last.inward
      expect(
        await hits(page, steps.length - 1, [
          [edge, apex],
          [edge, low],
          [last.end + last.inward * (point + 1), low],
        ]),
      ).toEqual([true, false, true])
    })

for (const dir of ['ltr', 'rtl'] as const)
  test(`in ${dir}, a one-line bar's point sits at half its height`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 800 })
    await mountSteps(page, steps, dir)
    const last = await shape(page, steps.length - 1)
    expect(
      Math.abs(last.mark - (last.top + last.height / 2)),
    ).toBeLessThanOrEqual(1)
    const edge = last.end + last.inward
    expect(
      await hits(page, steps.length - 1, [
        [edge, last.top + last.height / 2],
        [edge, last.top + 2],
        [edge, last.bottom - 2],
      ]),
    ).toEqual([true, false, false])
  })

test(
  'axe finds nothing with the first, a middle and every step done, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    for (const current of [0, 2, steps.length]) {
      await mount(page, current)
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        await page.evaluate(() => {
          document.body.style.background = 'var(--mc-ground)'
          document.body.style.color = 'var(--mc-ink)'
        })
        await landed(page)
        expect(
          (
            await new AxeBuilder({ page })
              .withTags([
                'wcag2a',
                'wcag2aa',
                'wcag21a',
                'wcag21aa',
                'wcag22aa',
              ])
              .analyze()
          ).violations,
          `${current} of ${steps.length}, ${scheme}`,
        ).toEqual([])
      }
    }
  },
)

test('it fills a shrink-to-fit parent, a flex row and a PageHeader status, and shows every label', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 800 })
  await page.evaluate((steps) => {
    const { ui, h, mount } = window.harness
    const stepper = (label: string) =>
      h(ui.Stepper, { label, steps, current: 1 })
    return mount(
      h(
        'main',
        null,
        h('div', { style: { display: 'flex' } }, stepper('In a row')),
        h(ui.PageHeader, {
          title: 'Task',
          status: stepper('In a header'),
        }),
      ),
    )
  }, steps)
  for (const name of ['In a row', 'In a header']) {
    const bar = page.getByRole('list', { name })
    const rem = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.documentElement).fontSize),
    )
    expect((await bar.boundingBox())!.width, name).toBeGreaterThan(30 * rem)
    for (const step of steps)
      expect(
        (await bar.getByText(step, { exact: true }).boundingBox())!.width,
        `${name}: ${step}`,
      ).toBeGreaterThan(20)
  }
})
