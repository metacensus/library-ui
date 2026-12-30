import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'
import { site } from './origins'
import {
  MORPH_MS,
  RUN_MS,
} from '../packages/library-ui/src/glyphs/evidenceConsensusSteps.js'
import { displayScript } from '@metacensus/library-ui'
import { contrast, drawn } from './rules/contrast'

const widths = [375, 768, 1280]
const schemes = ['light', 'dark'] as const
/** A viewport short enough that the footer starts below the fold. */
const height = 600

/** The harness's `SiteFooter`, below a spacer unless it is to start in view. */
const mountReact = (spacer: boolean) => async (page: Page) => {
  await page.goto('/')
  await page.evaluate((spacer) => {
    const { ui, h, mount } = window.harness
    document.body.style.margin = '0'
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    return mount(
      h(
        'div',
        null,
        h('main', null, h('h1', null, 'A page')),
        spacer ? h('div', { style: { height: '200vh' } }) : null,
        h(ui.SiteFooter),
      ),
    )
  }, spacer)
}

/** The Astro site's `Footer.astro` on `/`, then the React harness's `SiteFooter`. */
const renderings = {
  astro: (page: Page) => page.goto(`${site}/`),
  react: mountReact(true),
}

/** `motion`, the viewer's stored choice: `still`, or `full` over the OS's. */
type Open = {
  width?: number
  scheme?: 'light' | 'dark'
  motion?: 'still' | 'full'
}

/** The page with a clock only the test moves, and its lockup attached. */
const open = async (
  page: Page,
  render: (typeof renderings)[keyof typeof renderings],
  { width = 1280, scheme = 'light', motion }: Open = {},
) => {
  await page.setViewportSize({ width, height })
  await page.emulateMedia({ colorScheme: scheme })
  if (motion)
    await page.addInitScript(
      (motion) => localStorage.setItem('mc-motion', motion),
      motion,
    )
  // As a consumer's <head> does, before the page draws. An init script, as the site's CSP bars an inline one, run as soon as the document has its root.
  await page.addInitScript(
    `const run = () => { ${displayScript} }; if (document.documentElement) run(); else new MutationObserver((_, observer) => { if (!document.documentElement) return; observer.disconnect(); run() }).observe(document, { childList: true })`,
  )
  // Each element observed, so a test can tell the driver has claimed it.
  await page.addInitScript(() => {
    const observed = new WeakSet<Element>()
    ;(window as unknown as { observed: WeakSet<Element> }).observed = observed
    const observe = IntersectionObserver.prototype.observe
    IntersectionObserver.prototype.observe = function (el) {
      observed.add(el)
      return observe.call(this, el)
    }
  })
  // The browser's own timers, kept for axe before the clock replaces them.
  await page.context().addInitScript(() => {
    ;(window as unknown as Held).heldTimers = { setTimeout, clearTimeout }
  })
  // Paused before the page loads, as the clock replays both in the document it loads.
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  await render(page)
  const box = page.locator('.mc-evidence-consensus')
  await box.waitFor({ state: 'attached' })
  return box
}

/** Scrolls the box to the middle of the view, or the page to the top, and resolves once the driver has reported on the box. */
const scroll = (box: Locator, to: 'box' | 'top') =>
  box.evaluate(
    (el, to) =>
      new Promise<void>((resolve) => {
        // Observers report in the order they were made: this one, after the driver's.
        const observer = new IntersectionObserver(() => {
          observer.disconnect()
          resolve()
        })
        observer.observe(el)
        if (to === 'box') el.scrollIntoView({ block: 'center' })
        else scrollTo(0, 0)
      }),
    to,
  )
/** Resolves once the driver, which claims the box first, has reported on it,
 *  wherever the page is. */
const reported = async (box: Locator) => {
  // Observers report in the order they were made: wait for the driver's.
  await expect
    .poll(() =>
      box.evaluate((el) =>
        (window as unknown as { observed: WeakSet<Element> }).observed.has(el),
      ),
    )
    .toBe(true)
  await box.evaluate(
    (el) =>
      new Promise<void>((resolve) => {
        const observer = new IntersectionObserver(() => {
          observer.disconnect()
          resolve()
        })
        observer.observe(el)
      }),
  )
}
const scrollIn = (box: Locator) => scroll(box, 'box')
const scrollOut = (box: Locator) => scroll(box, 'top')

const opacity = (el: Locator) =>
  el.evaluate((node) => getComputedStyle(node).opacity)
const inline = (box: Locator) =>
  box.evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>('*')]
      .map((node) => node.style.opacity + node.style.transform)
      .join(''),
  )

type Timers = Pick<typeof window, 'setTimeout' | 'clearTimeout'>
/** The window, with the timers it is not using held aside. */
type Held = Timers & { heldTimers: Timers }

/** Axe waits on timers, so it runs on the browser's own; the clock stays paused. */
const violations = async (page: Page) => {
  // Puts the held timers in the window's place, and holds the window's.
  const swap = () =>
    page.evaluate(() => {
      const w = window as unknown as Held
      const { setTimeout, clearTimeout } = w
      Object.assign(w, w.heldTimers)
      w.heldTimers = { setTimeout, clearTimeout }
    })
  await swap()
  try {
    return (await new AxeBuilder({ page }).analyze()).violations
  } finally {
    await swap()
  }
}

/** The driver reports on a box that starts in view as one that was never out of it, so a test that scrolls waits for the arm. */
const armed = (box: Locator) =>
  expect(part(box, 'wordmark')).toHaveCSS('opacity', '0')

const part = (box: Locator, name: string) =>
  box.locator(`.mc-evidence-consensus-${name}`)

/** Records each attribute written inside the lockup, from before the page's own scripts, so no write can precede it. */
const recordWrites = (page: Page) =>
  page.addInitScript(() => {
    const writes: string[] = []
    ;(window as unknown as { writes: string[] }).writes = writes
    new MutationObserver((records) => {
      for (const r of records)
        if ((r.target as Element).closest('.mc-evidence-consensus'))
          writes.push(r.attributeName!)
    }).observe(document, { attributes: true, subtree: true })
  })
const writes = (page: Page) =>
  page.evaluate(() => (window as unknown as { writes: string[] }).writes)

type Rect = { x: number; y: number; width: number; height: number }
/** In the document's coordinates, so it is the same wherever the page is scrolled. */
const rect = (l: Locator) =>
  l.evaluate((el): Rect => {
    const r = el.getBoundingClientRect()
    return {
      x: r.x + scrollX,
      y: r.y + scrollY,
      width: r.width,
      height: r.height,
    }
  })
const gap = (a: Rect, b: Rect) =>
  Math.max(
    a.x - (b.x + b.width),
    b.x - (a.x + a.width),
    a.y - (b.y + b.height),
    b.y - (a.y + a.height),
  )

for (const [name, render] of Object.entries(renderings)) {
  test.describe(name, () => {
    test('requestAnimationFrame moves only as the test runs the clock', async ({
      page,
    }) => {
      await open(page, render)
      await page.evaluate(() => {
        const w = window as unknown as { frames: number }
        w.frames = 0
        const tick = () => {
          w.frames++
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
      await page.waitForTimeout(200)
      const frames = () =>
        page.evaluate(() => (window as unknown as { frames: number }).frames)
      expect(await frames()).toBe(0)
      await page.clock.runFor(100)
      expect(await frames()).toBeGreaterThan(3)
    })

    for (const width of widths) {
      for (const scheme of schemes) {
        test(`at ${width} in ${scheme}: it plays in its place, in one colour, and settles`, async ({
          page,
        }, testInfo) => {
          const box = await open(page, render, { width, scheme })
          const narrow = width < 768
          const footer = page.locator('footer.mc-footer')
          const tagline = footer.locator('.mc-footer-tagline')
          const columns = footer.locator('.mc-footer-column')
          const heading = footer.locator('.mc-footer-heading').first()
          const sentence = part(box, 'sentence')

          // Armed out of view: the mark alone.
          await armed(box)
          await expect(part(box, 'lead')).toHaveCSS('opacity', '0')

          await scrollIn(box)
          await page.clock.runFor(MORPH_MS + 100)
          expect(await opacity(part(box, 'lead'))).toBe('1')
          expect(await opacity(part(box, 'trail'))).toBe('1')
          expect(await opacity(part(box, 'wordmark'))).toBe('0')
          await testInfo.attach('statement', {
            body: await footer.screenshot(),
            contentType: 'image/png',
          })

          const mid = {
            box: await rect(box),
            sentence: await rect(sentence),
            brand: await rect(footer.locator('.mc-footer-brand')),
            tagline: await rect(tagline),
            columns: await Promise.all((await columns.all()).map(rect)),
          }
          // The sentence starts at the box's left edge, on its centre line, and stays in the brand column.
          expect(Math.abs(mid.sentence.x - mid.box.x)).toBeLessThan(1)
          expect(
            Math.abs(
              mid.sentence.y +
                mid.sentence.height / 2 -
                (mid.box.y + mid.box.height / 2),
            ),
          ).toBeLessThan(1)
          expect(mid.sentence.x + mid.sentence.width).toBeLessThanOrEqual(
            mid.brand.x + mid.brand.width,
          )
          for (const column of mid.columns)
            expect(gap(mid.sentence, column)).toBeGreaterThan(0)
          expect(gap(mid.sentence, mid.tagline)).toBeGreaterThan(0)
          expect(
            await page.evaluate(
              () =>
                document.documentElement.scrollWidth <=
                document.documentElement.clientWidth,
            ),
          ).toBe(true)

          // Its words read on the footer, and the mark and the letters are one colour.
          const [surface] = await drawn(footer, ['var(--mc-surface)'])
          for (const word of ['lead', 'trail']) {
            const [ink] = await drawn(part(box, word), ['color'])
            expect(contrast(ink!, surface!), word).toBeGreaterThanOrEqual(4.5)
          }
          const [stroke, fill] = await Promise.all([
            part(box, 'mark')
              .locator('svg')
              .evaluate((el) => getComputedStyle(el).stroke),
            part(box, 'wordmark')
              .locator('svg')
              .evaluate((el) => getComputedStyle(el).fill),
          ])
          expect(stroke).toBe(fill)
          if (runsAxe(page)) expect(await violations(page)).toEqual([])

          // Past the run it is the lockup again, with no inline style, and nothing else moved.
          await page.clock.runFor(RUN_MS)
          expect(await inline(box)).toBe('')
          expect(await opacity(part(box, 'wordmark'))).toBe('1')
          expect(await opacity(part(box, 'lead'))).toBe('0')
          const rest = {
            box: await rect(box),
            tagline: await rect(tagline),
            columns: await Promise.all((await columns.all()).map(rect)),
          }
          expect(rest.tagline).toEqual(mid.tagline)
          expect(rest.columns).toEqual(mid.columns)
          expect(Math.abs(rest.box.x - rest.tagline.x)).toBeLessThan(1)
          if (!narrow) {
            const h = await rect(heading)
            expect(
              Math.abs(rest.box.y + rest.box.height / 2 - (h.y + h.height / 2)),
            ).toBeLessThan(1)
          }
          if (runsAxe(page)) expect(await violations(page)).toEqual([])
        })
      }
    }

    test('it prints as the lockup, armed or mid-play', async ({
      page,
    }, testInfo) => {
      const box = await open(page, render)
      const footer = page.locator('footer.mc-footer')
      const printed = async () => {
        await page.emulateMedia({ media: 'print' })
        expect([
          await opacity(part(box, 'wordmark')),
          await opacity(part(box, 'lead')),
          await opacity(part(box, 'trail')),
          await part(box, 'mark').evaluate(
            (el) => getComputedStyle(el).transform,
          ),
        ]).toEqual(['1', '0', '0', 'none'])
        const shot = await footer.screenshot()
        await page.emulateMedia({ media: 'screen' })
        return shot
      }

      await armed(box)
      await testInfo.attach('print', {
        body: await printed(),
        contentType: 'image/png',
      })
      // On screen it is still armed: the mark offset, the wordmark hidden.
      await expect(part(box, 'wordmark')).toHaveCSS('opacity', '0')
      expect(
        await part(box, 'mark').evaluate(
          (el) => getComputedStyle(el).transform,
        ),
      ).not.toBe('none')

      await scrollIn(box)
      await page.clock.runFor(MORPH_MS + 100)
      expect(await opacity(part(box, 'lead'))).toBe('1')
      await printed()
    })

    test('scrolling out and in plays it again', async ({ page }) => {
      const box = await open(page, render)
      await armed(box)
      await scrollIn(box)
      await page.clock.runFor(RUN_MS + 100)
      expect(await inline(box)).toBe('')
      await scrollOut(box)
      expect(await opacity(part(box, 'wordmark'))).toBe('0')
      await scrollIn(box)
      await page.clock.runFor(MORPH_MS + 100)
      expect(await opacity(part(box, 'lead'))).toBe('1')
    })

    test('stopping animations mid-play lands on the lockup', async ({
      page,
    }) => {
      const box = await open(page, render)
      await armed(box)
      await scrollIn(box)
      await page.clock.runFor(MORPH_MS + 100)
      expect(await opacity(part(box, 'lead'))).toBe('1')
      await page.evaluate(() => document.documentElement.classList.add('still'))
      await page.clock.runFor(50)
      expect(await inline(box)).toBe('')
      expect(await opacity(part(box, 'wordmark'))).toBe('1')
      expect(await opacity(part(box, 'lead'))).toBe('0')
    })

    for (const how of ['reduced motion', 'a stored choice'] as const) {
      test(`it stays the lockup under ${how}`, async ({ page, browser }) => {
        const motion = how === 'a stored choice' ? 'still' : undefined
        const context = motion
          ? undefined
          : await browser.newContext({
              reducedMotion: 'reduce',
              viewport: { width: 1280, height },
            })
        const target = context ? await context.newPage() : page
        await recordWrites(target)
        const box = await open(target, render, { motion })
        await scrollIn(box)
        await scrollOut(box)
        await scrollIn(box)
        await target.clock.runFor(RUN_MS)
        expect(await writes(target)).toEqual([])
        expect(await opacity(part(box, 'wordmark'))).toBe('1')
        await context?.close()
      })
    }

    test('it plays under reduced motion when the viewer chose full motion', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        reducedMotion: 'reduce',
        viewport: { width: 1280, height },
      })
      const page = await context.newPage()
      const box = await open(page, render, { motion: 'full' })
      await armed(box)
      await scrollIn(box)
      await page.clock.runFor(MORPH_MS + 100)
      expect(await opacity(part(box, 'lead'))).toBe('1')
      await context.close()
    })
  })
}

test.describe('react driver', () => {
  test('a footer in view at load stays the lockup until it leaves view', async ({
    page,
  }) => {
    await recordWrites(page)
    const box = await open(page, mountReact(false))
    await reported(box)
    await page.clock.runFor(RUN_MS)
    expect(await writes(page)).toEqual([])
    expect(await opacity(part(box, 'wordmark'))).toBe('1')
    // The driver was running: out of view, it arms.
    await page.setViewportSize({ width: 1280, height: 50 })
    await armed(box)
  })

  test('a second claim on a root returns the held stop, and a claim after its release drives it again', async ({
    page,
  }) => {
    const box = await open(page, renderings.react)
    // Armed, so the component has claimed the box: `held` is its stop.
    await armed(box)
    const claims = await box.evaluate((node) => {
      const el = node as HTMLElement
      const { playEvidenceConsensus } = window.harness.ui
      const held = playEvidenceConsensus(el)
      const again = playEvidenceConsensus(el)
      held()
      const next = playEvidenceConsensus(el)
      return { same: held === again, renewed: next !== held }
    })
    expect(claims).toEqual({ same: true, renewed: true })
    // Released, then claimed again out of view: it arms, plays and settles.
    await armed(box)
    await scrollIn(box)
    await page.clock.runFor(MORPH_MS + 100)
    expect(await opacity(part(box, 'lead'))).toBe('1')
    await page.clock.runFor(RUN_MS)
    expect(await inline(box)).toBe('')
  })
})
