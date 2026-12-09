import { expect, test, type Page } from '@playwright/test'
import { contrast, drawn } from './rules/contrast'

const astroPort = Number(process.env.HARNESS_PORT ?? 5919) + 2
const widths = [375, 1280]
const schemes = ['light', 'dark'] as const

const mountFooter = async (page: Page, withLine: boolean) => {
  await page.goto('/')
  await page.evaluate((withLine) => {
    const { ui, h, mount } = window.harness
    document.body.style.margin = '0'
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    const line = h(
      'span',
      null,
      'Code licensed ',
      h(
        'a',
        { href: 'https://www.gnu.org/licenses/agpl-3.0.html', rel: 'license' },
        'AGPL-3.0',
      ),
      '; how we handle your data is in our ',
      h('a', { href: '/legal/' }, 'privacy notice'),
      '.',
    )
    return mount(h(ui.SiteFooter, withLine ? { line } : null))
  }, withLine)
}

for (const width of widths) {
  for (const scheme of schemes) {
    test(`React at ${width} in ${scheme}: SiteFooter's line closes the foot, legible and wrapped`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.emulateMedia({ colorScheme: scheme })
      await mountFooter(page, true)
      const footer = page.locator('footer.mc-footer')
      const line = footer.locator('.mc-footer-line')
      expect(
        await footer.evaluate((el) => el.lastElementChild?.className),
      ).toBe('mc-footer-line')

      const [bg] = await drawn(footer, ['background-color'])
      for (const el of [line, ...(await line.locator('a').all())]) {
        const [fg] = await drawn(el, ['color'])
        expect(contrast(fg!, bg!)).toBeGreaterThanOrEqual(4.5)
      }
      const [rule] = await drawn(line, ['border-top-color'])
      const [ground] = await drawn(line, ['var(--mc-ground)'])
      expect(rule).toEqual(ground)
      expect(contrast(rule!, bg!)).toBeGreaterThanOrEqual(1.2)

      const edges = await footer.evaluate((el) => {
        const f = el.getBoundingClientRect()
        const s = getComputedStyle(el)
        const l = el.querySelector('.mc-footer-line')!.getBoundingClientRect()
        return {
          dLeft: l.left - (f.left + parseFloat(s.paddingLeft)),
          dRight: f.right - parseFloat(s.paddingRight) - l.right,
        }
      })
      expect(Math.abs(edges.dLeft)).toBeLessThanOrEqual(1)
      expect(Math.abs(edges.dRight)).toBeLessThanOrEqual(1)

      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      ).toBe(true)
      expect(await line.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
        true,
      )
      const lines = await line.evaluate((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return new Set(
          [...range.getClientRects()].map((r) => Math.round(r.top)),
        ).size
      })
      if (width >= 1280) expect(lines).toBe(1)
      else expect(lines).toBeGreaterThanOrEqual(2)
    })
  }
}

test('React: SiteFooter without a line has none, and ends with its columns', async ({
  page,
}) => {
  await mountFooter(page, false)
  const footer = page.locator('footer.mc-footer')
  await expect(footer.locator('.mc-footer-line')).toHaveCount(0)
  expect(await footer.evaluate((el) => el.lastElementChild?.className)).toBe(
    'mc-footer-columns',
  )
})

test('Astro: Footer.astro renders a line only when its slot is filled', async ({
  page,
}) => {
  await page.goto(`http://localhost:${astroPort}/site-footer/`)
  await expect(page.locator('#astro .mc-footer-line')).toHaveCount(0)
  const footer = page.locator('#line footer.mc-footer')
  await expect(footer.locator(':scope > :last-child')).toHaveClass(
    'mc-footer-line',
  )
  await expect(footer.locator('.mc-footer-line a[rel="license"]')).toHaveCount(
    1,
  )
})
