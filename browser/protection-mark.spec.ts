import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { ButtonBadge } from '@metacensus/library-ui'
import { contrast, drawn } from './rules/contrast'

const cases: Record<string, ButtonBadge[]> = {
  one: ['user-signature'],
  two: ['user-signature', 'org-signature'],
  chain: ['user-signature', 'hash-chain'],
  all: ['user-signature', 'org-signature', 'hash-chain'],
}

/** One mark per case in a list, a record with none among them, each beside its
 *  words, and a paragraph with a mark in its line. */
const mount = (page: Page) =>
  page.evaluate((cases) => {
    const { ui, h, mount } = window.harness
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Records'),
        h(
          'ul',
          { style: { listStyle: 'none', padding: 0 } },
          ...Object.entries(cases).map(([id, protections]) =>
            h(
              'li',
              { key: id, id, style: { display: 'flex', gap: '12px' } },
              h('span', { style: { inlineSize: '96px' } }, [
                h(ui.ProtectionMark, { key: 'm', protections }),
              ]),
              `Record ${id}`,
            ),
          ),
          h(
            'li',
            { id: 'none', style: { display: 'flex', gap: '12px' } },
            h(
              'span',
              { style: { inlineSize: '96px' } },
              h(ui.ProtectionMark, { protections: [] }),
            ),
            'Record none',
          ),
        ),
        h(
          'p',
          { id: 'line' },
          h('span', { id: 'words' }, 'Ada '),
          h(ui.ProtectionMark, {
            protections: cases.all!,
            signer: 'Ada',
          }),
          ' 14 Dec',
        ),
      ),
    )
  }, cases)

const mark = (page: Page, id: string) =>
  page.locator(`#${id} .mc-protection-mark`)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await mount(page)
})

test('a mark names each protection, a signer replaces its author, and none draws nothing', async ({
  page,
}) => {
  await expect(mark(page, 'one')).toHaveAttribute(
    'aria-label',
    'Protected: signed by its author',
  )
  await expect(mark(page, 'all')).toHaveAttribute(
    'aria-label',
    'Protected: signed by its author, signed by an organization, recorded in the hash chain',
  )
  await expect(
    page.getByRole('img', {
      name: 'Protected: signed by Ada, signed by an organization, recorded in the hash chain',
    }),
  ).toHaveCount(1)
  await expect(mark(page, 'none')).toHaveCount(0)
  await expect(mark(page, 'all')).toHaveText('')
})

test('it draws the lock and one key a signature and a chain, none touching another', async ({
  page,
}) => {
  const counts = { one: 2, two: 3, chain: 3, all: 4 }
  for (const [id, n] of Object.entries(counts)) {
    const boxes = await mark(page, id)
      .locator('svg')
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          return [r.left, r.right, r.top, r.bottom]
        }),
      )
    expect(boxes, id).toHaveLength(n)
    for (let i = 1; i < boxes.length; i++)
      expect(boxes[i]![0], `${id} glyph ${i}`).toBeGreaterThanOrEqual(
        boxes[i - 1]![1]! + 2,
      )
    const how = (await mark(page, id)
      .locator('.mc-protection-mark-how')
      .boundingBox())!
    const rest = boxes.slice(1)
    expect(rest[0]![0]).toBeGreaterThan(how.x)
    expect(rest.at(-1)![1]).toBeLessThan(how.x + how.width)
  }
})

test('marks line up in a column, and stand on the line of text', async ({
  page,
}) => {
  const lefts = await Promise.all(
    Object.keys(cases).map(
      async (id) => (await mark(page, id).boundingBox())!.x,
    ),
  )
  expect(new Set(lefts).size).toBe(1)
  const heights = await Promise.all(
    Object.keys(cases).map(async (id) =>
      Math.round((await mark(page, id).boundingBox())!.height),
    ),
  )
  expect(new Set(heights).size).toBe(1)
  const centre = async (selector: string) => {
    const box = (await page.locator(selector).boundingBox())!
    return box.y + box.height / 2
  }
  expect(
    Math.abs(
      (await centre('#line .mc-protection-mark')) - (await centre('#words')),
    ),
  ).toBeLessThanOrEqual(3)
})

test('the lock reads at 4.5 to 1 on the lavender, and the keys on the white, in light and dark', async ({
  page,
}) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    const outer = mark(page, 'all')
    const [lock, fill] = await drawn(outer, ['color', 'background-color'])
    expect(contrast(lock!, fill!), `${scheme} lock`).toBeGreaterThanOrEqual(4.5)
    const how = outer.locator('.mc-protection-mark-how')
    const [key, white] = await drawn(how, ['color', 'background-color'])
    expect(contrast(key!, white!), `${scheme} keys`).toBeGreaterThanOrEqual(4.5)
    expect(
      contrast(white!, fill!),
      `${scheme} the pills`,
    ).toBeGreaterThanOrEqual(1.25)
  }
})

test('axe finds nothing in light or dark', async ({ page }) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
})

test('under forced colours both pills keep a visible edge and the glyphs a visible colour', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'forced colours are emulated in Chromium',
  )
  await page.emulateMedia({ forcedColors: 'active' })
  const outer = mark(page, 'all')
  for (const pill of [outer, outer.locator('.mc-protection-mark-how')]) {
    const { edge, canvas, width, style } = await pill.evaluate((el) => ({
      edge: getComputedStyle(el).borderTopColor,
      canvas: getComputedStyle(el).backgroundColor,
      width: getComputedStyle(el).borderTopWidth,
      style: getComputedStyle(el).borderTopStyle,
    }))
    expect(width).toBe('1px')
    expect(style).toBe('solid')
    expect(edge).not.toBe(canvas)
    expect(edge).not.toMatch(/^rgba\(.*,\s*0\)$/)
  }
  for (const svg of await outer.locator('svg').all()) {
    const { fill, stroke } = await svg
      .locator('path')
      .first()
      .evaluate((el) => ({
        fill: getComputedStyle(el).fill,
        stroke: getComputedStyle(el).stroke,
      }))
    expect(fill !== 'none' || stroke !== 'none').toBe(true)
  }
})
