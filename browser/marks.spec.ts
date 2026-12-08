import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { ReactNode } from 'react'
import { join } from 'node:path'
import { contrast, drawn } from './rules/contrast'

const LAVENDER = 'rgb(208, 181, 230)'
const PURPLE = 'rgb(59, 14, 117)'
const SIZES = [16, 24, 96]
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

async function mount(page: Page, ancestor: string | undefined, ground: string) {
  await page.goto('/')
  await page.evaluate(
    ([ancestor, ground]) => {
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
          each(h(ui.MetaCensusMark, { className: 'tested' }), 'mark'),
          each(h(ui.MetaCensusLockup, { className: 'tested' }), 'lockup'),
          each(h(ui.MetaCensusWordmark, { className: 'tested' }), 'wordmark'),
          each(
            h(ui.MetaCensusArrow, {
              className: 'tested arrow',
              title: 'Arrow',
            }),
            'arrow',
          ),
          [0, 0.5, 1].map((progress) =>
            each(
              h(ui.LogoArrowMorph, { progress, className: 'tested morph' }),
              `morph${progress}`,
            ),
          ),
        ),
      )
    },
    [ancestor, ground] as const,
  )
}

/** Every drawn shape's computed paint: `fill` of the filled marks, `stroke` of the lines. */
const paints = (page: Page) =>
  page.locator('.tested').evaluateAll((svgs) =>
    svgs.flatMap((svg) => {
      const stroked = svg.matches('.arrow, .morph')
      return [...svg.querySelectorAll('rect, path, line')].map((shape) =>
        getComputedStyle(shape).getPropertyValue(stroked ? 'stroke' : 'fill'),
      )
    }),
  )

for (const scheme of SCHEMES)
  for (const ground of GROUNDS) {
    const label = `${scheme.name} on ${ground}`
    test(`every auto mark is ${scheme.dark ? 'lavender' : 'purple'}, legible and still: ${label}`, async ({
      page,
    }, testInfo) => {
      await page.emulateMedia({ colorScheme: scheme.os })
      await mount(page, scheme.ancestor, ground)
      const shapes = await paints(page)
      expect(shapes.length).toBeGreaterThan(0)
      expect(new Set(shapes)).toEqual(
        new Set([scheme.dark ? LAVENDER : PURPLE]),
      )

      const marks = page.locator('.tested')
      for (const size of SIZES) {
        await page.addStyleTag({
          content: `.tested { height: ${size}px !important; min-height: 0 !important }`,
        })
        const [ink, back] = await drawn(marks.first(), [
          scheme.dark ? LAVENDER : PURPLE,
          ground,
        ])
        expect(
          contrast(ink!, back!),
          `${label} at ${size}px`,
        ).toBeGreaterThanOrEqual(4.5)
        await testInfo.attach(`${label} ${size}px`, {
          body: await page.locator('main').screenshot(),
          contentType: 'image/png',
        })
      }

      // No fog and nothing that moves.
      expect(
        await marks.evaluateAll((svgs) =>
          svgs.map((svg) => ({
            filter: getComputedStyle(svg).filter,
            parts: svg.querySelectorAll('filter, use, animate, .mc-halo')
              .length,
          })),
        ),
      ).toEqual((await marks.all()).map(() => ({ filter: 'none', parts: 0 })))
      for (const reducedMotion of ['reduce', 'no-preference'] as const) {
        await page.emulateMedia({ colorScheme: scheme.os, reducedMotion })
        expect(await page.evaluate(() => document.getAnimations().length)).toBe(
          0,
        )
      }
      await page.evaluate(() => document.documentElement.classList.add('still'))
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)

      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    })
  }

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
    expect(fills).toHaveLength(6)
    expect(new Set(fills)).toEqual(new Set([fill]))
  }
})
