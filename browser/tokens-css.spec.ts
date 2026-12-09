import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { Features, transform } from 'lightningcss'

const source = readFileSync(
  new URL('../packages/library-ui/src/css/tokens.css', import.meta.url),
)
// `include` lowers whatever the targets.
const lowered = transform({
  filename: 'tokens.css',
  code: source,
  include: Features.LightDark,
}).code.toString()
const sheets = { native: source.toString(), lowered }

// Every `--mc-*` property the file declares, each painted as the two things a
// value can be: a colour and a shadow.
const names = [...new Set(source.toString().match(/--mc-[\w-]+(?=:)/g))]
const paint = names
  .map(
    (name, i) =>
      `#t${i} { background-color: var(${name}); box-shadow: var(${name}); }`,
  )
  .join('\n')
const tiles = names.map((_, i) => `<i id="t${i}"></i>`).join('')

const paintOf = async (
  page: Page,
  css: string,
  root: string,
  scope: string,
) => {
  await page.setContent(
    `<!doctype html><html class="${root}"><style>${css}\n${paint}</style><body><div class="${scope}">${tiles}</div></body></html>`,
  )
  return page.evaluate((count) => {
    const out: string[] = []
    for (let i = 0; i < count; i++) {
      const s = getComputedStyle(document.getElementById(`t${i}`)!)
      // lightningcss folds a `color-mix()` of constants into `rgba()`, which a
      // browser serializes as `color(srgb …)` when it mixes: one colour, two spellings.
      const srgb = (v: string) =>
        v.replace(
          /color\(srgb ([-+\d.eE]+) ([-+\d.eE]+) ([-+\d.eE]+)(?: \/ ([-+\d.eE]+))?\)/g,
          (_, r, g, b, a = 1) =>
            `rgba(${[r, g, b].map((c) => Math.round(c * 255)).join(', ')}, ${a})`,
        )
      out.push(srgb(`${s.backgroundColor} | ${s.boxShadow}`))
    }
    return out
  }, names.length)
}

const cases = [
  ['a light scope under a dark root', 'dark', 'light'],
  ['a dark scope under a light root', 'light', 'dark'],
  ['a light root, no scope', 'light', ''],
  ['a dark root, no scope', 'dark', ''],
] as const

for (const [title, root, scope] of cases) {
  test(`the lowered tokens paint as the native ones do: ${title}`, async ({
    page,
  }) => {
    expect(await paintOf(page, sheets.lowered, root, scope)).toEqual(
      await paintOf(page, sheets.native, root, scope),
    )
  })
}

test("a scope gets its own scheme's --mc-card once lowered", async ({
  page,
}) => {
  const card = names.indexOf('--mc-card')
  const on = async (root: string, scope: string) =>
    (await paintOf(page, sheets.lowered, root, scope))[card]
  expect(await on('dark', 'light')).toBe(await on('light', ''))
  expect(await on('light', 'dark')).toBe(await on('dark', ''))
  expect(await on('light', '')).not.toBe(await on('dark', ''))
})

test.describe('the built sampler, whose CSS a build lowered', () => {
  test.use({
    baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 2}`,
  })

  test('its scopes paint their own scheme', async ({ page }) => {
    const card = names.indexOf('--mc-card')
    const light = (await paintOf(page, sheets.native, 'light', ''))[card]!
    const dark = (await paintOf(page, sheets.native, 'dark', ''))[card]!
    await page.goto('/tokens-css/')
    // Colours compared as the bytes they paint, whatever their spelling.
    const bytes = (selector: string, colour?: string) =>
      page.locator(selector).evaluate((e, colour) => {
        const context = document.createElement('canvas').getContext('2d')!
        context.fillStyle = colour ?? getComputedStyle(e).backgroundColor
        context.fillRect(0, 0, 1, 1)
        return [...context.getImageData(0, 0, 1, 1).data]
      }, colour)
    // WebKit rounds a mixed colour a step either way.
    for (const [scope, root] of [
      ['.scope.light', light],
      ['.scope.dark', dark],
    ] as const) {
      const got = await bytes(scope)
      const want = await bytes(scope, root.split(' | ')[0])
      got.forEach((v, i) =>
        expect(Math.abs(v - want[i]!)).toBeLessThanOrEqual(1),
      )
    }
  })
})
