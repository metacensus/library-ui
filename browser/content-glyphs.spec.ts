import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './shared'
import { runsAxe } from './review-desk'
import { drawn } from './rules/contrast.js'

const GLYPHS = [
  ['CodeGlyph', 'Code'],
  ['ResearchGlyph', 'Research'],
  ['RegulationGlyph', 'Regulation'],
  ['FundingGlyph', 'Funding'],
  ['PartnershipGlyph', 'Partnership'],
] as const

for (const scheme of ['light', 'dark'] as const)
  test(`each glyph is ink in the middle of its box, in ${scheme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate((glyphs) => {
      const { ui, h, mount } = window.harness
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Content glyphs'),
          h(
            'div',
            {
              style: { '--mc-icon-size': '48px', display: 'flex', gap: '16px' },
            },
            ...glyphs.map(([name, label]) => h(ui[name], { label, key: name })),
          ),
        ),
      )
    }, GLYPHS)
    // Ink geometry does not depend on the scheme; axe does.
    if (scheme === 'dark')
      for (const [, label] of GLYPHS) {
        const glyph = page.getByRole('img', { name: label, exact: true })
        await expect(glyph).toBeVisible()
        const box = (await glyph.boundingBox())!
        expect(box.width).toBeCloseTo(48, 1)
        expect(box.height).toBeCloseTo(48, 1)
        const [ink, ground] = await drawn(glyph, ['color', 'var(--mc-ground)'])
        const png = await glyph.screenshot()
        const got = await page.evaluate(
          async ({ data, ink, ground }) => {
            const image = new Image()
            image.src = `data:image/png;base64,${data}`
            await image.decode()
            const canvas = document.createElement('canvas')
            canvas.width = image.width
            canvas.height = image.height
            const context = canvas.getContext('2d', {
              willReadFrequently: true,
            })!
            context.drawImage(image, 0, 0)
            const { data: px } = context.getImageData(
              0,
              0,
              canvas.width,
              canvas.height,
            )
            const dist = (i: number, c: number[]) =>
              (px[i]! - c[0]!) ** 2 +
              (px[i + 1]! - c[1]!) ** 2 +
              (px[i + 2]! - c[2]!) ** 2
            let [l, t, r, b, n] = [canvas.width, canvas.height, 0, 0, 0]
            for (let y = 0; y < canvas.height; y++)
              for (let x = 0; x < canvas.width; x++) {
                const i = (y * canvas.width + x) * 4
                if (dist(i, ink) >= dist(i, ground)) continue
                n++
                l = Math.min(l, x)
                t = Math.min(t, y)
                r = Math.max(r, x + 1)
                b = Math.max(b, y + 1)
              }
            return {
              width: canvas.width,
              height: canvas.height,
              l,
              t,
              r,
              b,
              n,
            }
          },
          { data: png.toString('base64'), ink: ink!, ground: ground! },
        )
        const scale = got.width / 48
        const name = `${label} in ${scheme}`
        expect(got.n / (got.width * got.height), name).toBeGreaterThanOrEqual(
          0.08,
        )
        for (const gap of [got.l, got.t, got.width - got.r, got.height - got.b])
          expect(gap / scale, name).toBeGreaterThanOrEqual(1)
        expect(
          Math.abs((got.l + got.r) / 2 / scale - 24),
          name,
        ).toBeLessThanOrEqual(1.5)
        expect(
          Math.abs((got.t + got.b) / 2 / scale - 24),
          name,
        ).toBeLessThanOrEqual(1.5)
      }
    if (runsAxe(page))
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await info.attach(`content-glyphs-${scheme}.png`, {
      body: await page.locator('main').screenshot(),
      contentType: 'image/png',
    })
  })

test('beside 20px text a glyph is 25px square and inline-block', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'p',
        { id: 'line', style: { fontSize: '20px' } },
        'Code ',
        h(ui.CodeGlyph),
      ),
    )
  })
  const glyph = page.locator('#line .mc-icon')
  const box = (await glyph.boundingBox())!
  expect(box.width).toBeCloseTo(25, 1)
  expect(box.height).toBeCloseTo(25, 1)
  expect(await glyph.evaluate((el) => getComputedStyle(el).display)).toBe(
    'inline-block',
  )
})
