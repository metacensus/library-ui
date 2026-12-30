import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'
import { readFileSync } from 'node:fs'
import type { ReactNode } from 'react'
import { join } from 'node:path'
import { contrast, drawn } from './rules/contrast'

const LAVENDER = 'rgb(208, 181, 230)'
const PURPLE = 'rgb(59, 14, 117)'
const SCHEMES = [
  { name: 'dark from the OS', os: 'dark', ancestor: undefined, dark: true },
  { name: '.dark under a light OS', os: 'light', ancestor: 'dark', dark: true },
  { name: 'light from the OS', os: 'light', ancestor: undefined, dark: false },
  {
    name: '.light under a dark OS',
    os: 'dark',
    ancestor: 'light',
    dark: false,
  },
] as const
const GROUNDS = ['var(--mc-ground)', 'var(--mc-surface)'] as const

async function mount(
  page: Page,
  ancestor: string | undefined,
  ground: string,
  variant?: 'solid' | 'reversed',
) {
  await page.goto('/')
  await page.evaluate(
    ([ancestor, ground, variant]) => {
      const { ui, h, mount } = window.harness
      new Function(ui.displayScript)()
      const each = (node: ReactNode, key: string) =>
        h('div', { key, style: { padding: '8px' } }, node)
      return mount(
        h(
          'main',
          {
            className: ancestor,
            style: {
              background: ground,
              color: 'var(--mc-ink)',
              padding: '24px',
            },
          },
          h('h1', { key: 'h1' }, 'Marks'),
          each(h(ui.MetaCensusMark, { className: 'tested', variant }), 'mark'),
          each(
            h(ui.MetaCensusLockup, { className: 'tested', variant }),
            'lockup',
          ),
          each(
            h(ui.MetaCensusWordmark, { className: 'tested', variant }),
            'wordmark',
          ),
          each(
            h(ui.MetaCensusCeremonialMark, {
              className: 'tested ceremonial',
              variant,
            }),
            'ceremonial',
          ),
          each(
            h(ui.MetaCensusDiamond, {
              className: 'tested diamond',
              title: 'Diamond',
              variant,
            }),
            'diamond',
          ),
          each(
            h(ui.MetaCensusArrow, {
              className: 'tested arrow',
              title: 'Arrow',
              variant,
            }),
            'arrow',
          ),
          [0, 0.5, 1].map((progress) =>
            each(
              h(ui.LogoArrowMorph, {
                progress,
                className: 'tested morph',
                variant,
              }),
              `morph${progress}`,
            ),
          ),
        ),
      )
    },
    [ancestor, ground, variant] as const,
  )
}

/** The computed paint of every shape in each mark: `fill` of the filled
 *  marks, `stroke` of the lines. */
const paints = (page: Page) =>
  page.locator('.tested').evaluateAll((svgs) =>
    svgs.map((svg) => {
      const stroked = svg.matches('.arrow, .morph, .diamond')
      return [...svg.querySelectorAll('rect, path, line')].map((shape) =>
        getComputedStyle(shape).getPropertyValue(
          // The ceremonial mark's diamond is its one stroked shape.
          stroked || shape.getAttribute('fill') === 'none' ? 'stroke' : 'fill',
        ),
      )
    }),
  )

for (const scheme of SCHEMES)
  for (const ground of GROUNDS) {
    const label = `${scheme.name} on ${ground}`
    test(`every auto mark is ${scheme.dark ? 'lavender' : 'purple'} and legible: ${label}`, async ({
      page,
    }, testInfo) => {
      await page.emulateMedia({ colorScheme: scheme.os })
      await mount(page, scheme.ancestor, ground)
      const marks = await paints(page)
      expect(marks.length).toBeGreaterThan(0)
      for (const [i, shapes] of marks.entries())
        expect(shapes.length, `${label}, mark ${i}`).toBeGreaterThan(0)
      expect(new Set(marks.flat())).toEqual(
        new Set([scheme.dark ? LAVENDER : PURPLE]),
      )

      // The ground is resolved on `main`: `drawn` appends a span, which an
      // SVG shape can't hold.
      const [back, ...inks] = await drawn(page.locator('main'), [
        ground,
        ...marks.map((shapes) => shapes[0]!),
      ])
      for (const [i, ink] of inks.entries())
        expect(
          contrast(ink!, back!),
          `${label}, mark ${i}`,
        ).toBeGreaterThanOrEqual(4.5)
      await testInfo.attach(label, {
        body: await page.locator('main').screenshot(),
        contentType: 'image/png',
      })

      if (runsAxe(page))
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        )
    })
  }

test('no mark has a filter or moves, in any scheme', async ({ page }) => {
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme.os })
    await mount(page, scheme.ancestor, GROUNDS[0])
    const marks = page.locator('.tested')
    expect(
      await marks.evaluateAll((svgs) =>
        svgs.map((svg) => ({
          filter: getComputedStyle(svg).filter,
          parts: svg.querySelectorAll('filter, use, animate, .mc-halo').length,
        })),
      ),
      scheme.name,
    ).toEqual((await marks.all()).map(() => ({ filter: 'none', parts: 0 })))
    for (const reducedMotion of ['reduce', 'no-preference'] as const) {
      await page.emulateMedia({ colorScheme: scheme.os, reducedMotion })
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
    }
    await page.evaluate(() => document.documentElement.classList.add('still'))
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  }
})

test('solid and reversed each paint the same in every scheme, solid purple', async ({
  page,
}) => {
  for (const variant of ['solid', 'reversed'] as const) {
    const seen: string[][] = []
    for (const scheme of SCHEMES) {
      await page.emulateMedia({ colorScheme: scheme.os })
      await mount(page, scheme.ancestor, GROUNDS[0], variant)
      seen.push([...new Set((await paints(page)).flat())].sort())
    }
    expect(seen[0]!.length, variant).toBeGreaterThan(0)
    for (const colours of seen.slice(1))
      expect(colours, variant).toEqual(seen[0])
    if (variant === 'solid') expect(seen[0]).toEqual([PURPLE])
  }
})

test('the favicon draws lavender on a dark browser and #3B0E75 on a light one', async ({
  page,
}) => {
  const svg = readFileSync(
    join(import.meta.dirname, '../packages/library-ui/marks/favicon.svg'),
  )
  await page.route('**/favicon.svg', (route) =>
    route.fulfill({ body: svg, contentType: 'image/svg+xml' }),
  )
  for (const [colorScheme, fill] of [
    ['dark', LAVENDER],
    ['light', PURPLE],
  ] as const) {
    await page.emulateMedia({ colorScheme })
    await page.goto('/favicon.svg')
    const fills = await page
      .locator('path')
      .evaluateAll((paths) => paths.map((p) => getComputedStyle(p).fill))
    expect(fills.length).toBeGreaterThan(0)
    expect(new Set(fills)).toEqual(new Set([fill]))
  }
})
