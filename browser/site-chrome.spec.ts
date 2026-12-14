import { expect, test, type Page } from '@playwright/test'
import {
  FOOTER_COLUMNS,
  SECTION_LINKS,
} from '../packages/library-ui/src/site/links.js'

const sitePort = Number(process.env.HARNESS_PORT ?? 5919) + 1
const widths = [375, 768, 1280]
const schemes = ['light', 'dark'] as const

/** The Astro site's `/`, then the React harness with the same three pieces. */
const renderings = {
  astro: async (page: Page) => {
    await page.goto(`http://localhost:${sitePort}/`)
  },
  react: async (page: Page) => {
    await page.goto('/')
    await page.evaluate(
      (links) => {
        const { ui, h, mount } = window.harness
        document.body.style.margin = '0'
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
        return mount(
          h(
            'div',
            null,
            h(ui.SiteHeader),
            h(
              'nav',
              { className: 'mc-section-bar', 'aria-label': 'Sections' },
              ...links.map((l) =>
                h('a', { key: l.href, href: l.href }, l.label),
              ),
            ),
            h('main', null, h('h1', null, 'A page')),
            h(ui.SiteFooter),
          ),
        )
      },
      SECTION_LINKS as unknown as { label: string; href: string }[],
    )
  },
}

type Rect = { x: number; y: number; width: number; height: number }
const mid = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })
const gap = (a: Rect, b: Rect) =>
  Math.max(
    a.x - (b.x + b.width),
    b.x - (a.x + a.width),
    a.y - (b.y + b.height),
    b.y - (a.y + a.height),
  )

for (const [name, render] of Object.entries(renderings)) {
  for (const width of widths) {
    for (const scheme of schemes) {
      test(`${name} at ${width} in ${scheme}: header, section bar and footer lay out`, async ({
        page,
      }, testInfo) => {
        await page.setViewportSize({ width, height: 800 })
        await page.emulateMedia({ colorScheme: scheme })
        await render(page)
        const narrow = width < 768
        const header = page.locator('header.mc-header')
        const bar = page.locator('nav.mc-section-bar')
        const footer = page.locator('footer.mc-footer')
        const rect = async (l: ReturnType<Page['locator']>) =>
          (await l.boundingBox())!

        const h = await rect(header)
        const b = await rect(bar)
        await testInfo.attach('header', {
          body: await page.screenshot({
            clip: { x: 0, y: h.y, width, height: b.y + b.height - h.y },
          }),
          contentType: 'image/png',
        })

        // One centre line.
        expect(
          await bar.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true)
        const centreItem = await rect(
          header.locator(narrow ? '.mc-nav-menu' : '.mc-nav-links'),
        )
        const first = await rect(bar.locator('a').first())
        const last = await rect(bar.locator('a').last())
        const sectionMid = (first.x + last.x + last.width) / 2
        const client = await page.evaluate(
          () => document.documentElement.clientWidth,
        )
        expect(Math.abs(mid(centreItem).x - client / 2)).toBeLessThan(1)
        expect(Math.abs(sectionMid - client / 2)).toBeLessThan(1)
        expect(Math.abs(mid(centreItem).x - sectionMid)).toBeLessThan(1)

        // Each item is centred on the header's row.
        const border = await header.evaluate((el) =>
          parseFloat(getComputedStyle(el).borderBottomWidth),
        )
        const rowMid = h.y + (h.height - border) / 2
        const items = [
          header.locator('a.mc-header-home'),
          header.locator('.mc-header-actions'),
          ...(narrow
            ? [header.locator('.mc-nav-menu')]
            : [header.locator('.mc-nav-links a')]),
        ]
        for (const item of items) {
          const found = await item.all()
          expect(found.length).toBeGreaterThan(0)
          for (const r of await Promise.all(found.map((l) => rect(l)))) {
            expect(Math.abs(mid(r).y - rowMid)).toBeLessThan(1)
          }
        }

        // The footer.
        await footer.scrollIntoViewIfNeeded()
        await testInfo.attach('footer', {
          body: await footer.screenshot(),
          contentType: 'image/png',
        })
        expect(
          await page.evaluate(
            () =>
              document.documentElement.scrollWidth <=
              document.documentElement.clientWidth,
          ),
        ).toBe(true)
        const columns = footer.locator('.mc-footer-column')
        await expect(columns).toHaveCount(FOOTER_COLUMNS.length)
        for (const el of [
          footer.locator('.mc-footer-columns'),
          ...(await columns.all()),
        ]) {
          expect(await el.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
            true,
          )
        }
        const cols = await Promise.all((await columns.all()).map(rect))
        const brand = await rect(footer.locator('.mc-footer-brand'))
        cols.forEach((col, i) => {
          expect(gap(col, brand)).toBeGreaterThan(0)
          for (const other of cols.slice(i + 1))
            expect(gap(col, other)).toBeGreaterThan(0)
        })
        const lockup = await rect(footer.locator('.mc-footer-brand > a'))
        const lockupArt = await rect(
          footer.locator('.mc-footer-brand > a > .mc-evidence-consensus'),
        )
        const tagline = await rect(footer.locator('.mc-footer-tagline'))
        expect(Math.abs(lockup.width - lockupArt.width)).toBeLessThan(1)
        expect(Math.abs(lockup.x - tagline.x)).toBeLessThan(1)
        const others = [
          tagline,
          ...cols,
          ...(await Promise.all(
            (await footer.locator('.mc-footer-column > *').all()).map(rect),
          )),
        ]
        for (const o of others) expect(gap(lockup, o)).toBeGreaterThanOrEqual(3)

        if (!narrow) {
          expect(
            Math.max(...cols.map((c) => c.y)) -
              Math.min(...cols.map((c) => c.y)),
          ).toBeLessThan(1)
          const f = await rect(footer)
          const padEnd = await footer.evaluate((el) =>
            parseFloat(getComputedStyle(el).paddingRight),
          )
          const lastCol = cols[cols.length - 1]!
          expect(
            Math.abs(lastCol.x + lastCol.width - (f.x + f.width - padEnd)),
          ).toBeLessThan(1)
          const links = await footer.locator('.mc-footer-column a').all()
          expect(links.length).toBeGreaterThan(0)
          for (const link of links) {
            // The computed line-height is `normal`, so a one-letter clone
            // of the link measures one line in it.
            const { height, line } = await link.evaluate((el) => {
              const probe = el.cloneNode() as HTMLElement
              probe.textContent = 'A'
              el.after(probe)
              const line = probe.getBoundingClientRect().height
              probe.remove()
              return { height: el.getBoundingClientRect().height, line }
            })
            expect(Math.abs(height - line)).toBeLessThan(1)
          }
          const heading = await rect(
            footer.locator('.mc-footer-heading').first(),
          )
          expect(Math.abs(mid(lockup).y - mid(heading).y)).toBeLessThan(1)
        }
      })
    }
  }
}

for (const width of [375, 1280])
  test(`at ${width}, an anchor’s target lands below the section bar, with room for the ring`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await renderings.react(page)
    await page.evaluate(() => {
      const main = document.querySelector('main')!
      main.style.paddingBlockEnd = '200vh'
      const target = document.createElement('h2')
      target.id = 'target'
      target.textContent = 'A section'
      main.prepend(document.createElement('div'))
      main.firstElementChild!.setAttribute('style', 'height: 150vh')
      main.append(target)
      location.hash = '#target'
    })
    const bar = page.locator('nav.mc-section-bar')
    const target = page.locator('#target')
    await expect
      .poll(async () => (await target.boundingBox())!.y)
      .toBeLessThan(400)
    const b = (await bar.boundingBox())!
    const t = (await target.boundingBox())!
    expect(b.y).toBe(0)
    expect(t.y - (b.y + b.height)).toBeCloseTo(4, 0)
  })
