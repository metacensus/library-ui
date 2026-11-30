import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
const root = join(import.meta.dirname, '..')

/** Each package's entries that are input to a consumer's toolchain: nothing
 *  a page renders. */
const NOT_ELEMENTS = {
  'packages/library-ui': new Set([
    './pdf/anchor.schema.json',
    './pdf-assets/*',
    './theme.css',
    './tailwind3',
    './package.json',
  ]),
  'packages/library-ui-astro': new Set(['./route-inventory', './package.json']),
}

/** The names a package's `exports` publishes, as a page lists them. */
async function published(dir, notElements) {
  const base = join(root, dir)
  const { exports } = JSON.parse(
    readFileSync(join(base, 'package.json'), 'utf8'),
  )
  const names = []
  for (const [entry, target] of Object.entries(exports)) {
    if (notElements.has(entry)) continue
    const path = entry.slice(2)
    if (target.default) {
      const module = await import(join(base, target.default))
      const prefix = path && `${path}/`
      names.push(...Object.keys(module).map((binding) => prefix + binding))
    } else if (path.includes('*')) {
      const [sub, extension] = path.split('/*')
      for (const file of readdirSync(join(base, sub))) {
        if (file.endsWith(extension)) names.push(`${sub}/${file}`)
      }
    } else {
      names.push(path)
    }
  }
  return names
}

const NAME = String.raw`'[^'\\\n]+'`
const SHOWS = new RegExp(
  String.raw`^export const shows = \[\s*${NAME}(?:\s*,\s*${NAME})*\s*,?\s*\];?$`,
  'm',
)

/** The names in a page's one `export const shows = ['a', 'b']`, or `null`
 *  when the page has no list of only quoted names. */
function listed(source) {
  if (source.match(/export const shows\b/g)?.length !== 1) return null
  const list = source.match(SHOWS)
  return list && [...list[0].matchAll(/'([^']+)'/g)].map((n) => n[1])
}

function shown() {
  const pages = join(root, 'sampler/src/pages')
  return readdirSync(pages)
    .filter((file) => file.endsWith('.astro') && file !== 'index.astro')
    .map((file) => ({
      file,
      names: listed(readFileSync(join(pages, file), 'utf8')),
    }))
}

test('listed reads only a list of quoted names', () => {
  const cases = [
    ["export const shows = ['a', 'b']", ['a', 'b']],
    ["export const shows = ['a']\n", ['a']],
    ["export const shows = [\n  'a',\n  'b/c.css',\n];\n", ['a', 'b/c.css']],
    [
      "---\nimport x from 'y'\nexport const shows = ['a']\nconst z = 1\n---",
      ['a'],
    ],
    ["export const shows = ['a', ...b]", null],
    ['export const shows = ["a"]', null],
    ['export const shows = [`a`]', null],
    ["export const shows = ['a' + 'b']", null],
    ["export const shows = ['a', 'b'].concat(c)", null],
    ["export const shows = ['a', // why\n  'b']", null],
    ["export const shows = [/* why */ 'a']", null],
    ['export const shows = [a]', null],
    ["export const shows = ['a\\'b']", null],
    ["export const shows = ['a', 'b' 'c']", null],
    ['export const shows = []', null],
    ["export const shows = ['a']\nexport const shows = ['b']", null],
    ["const shows = ['a']", null],
  ]
  for (const [source, names] of cases) {
    assert.deepEqual(listed(source), names, source)
  }
})

test('every published element is shown by a page, and nothing else is named', async () => {
  const pages = shown()
  const named = pages.flatMap(({ names }) => names ?? [])
  const elements = (
    await Promise.all(
      Object.entries(NOT_ELEMENTS).map(([dir, not]) => published(dir, not)),
    )
  ).flat()

  assert.deepEqual(
    pages.filter(({ names }) => !names).map(({ file }) => file),
    [],
    'pages with no `shows` list of string literals',
  )
  assert.deepEqual(
    elements.filter((n) => !named.includes(n)),
    [],
    'published elements that no page shows',
  )
  assert.deepEqual(
    elements.filter((n, i) => elements.indexOf(n) !== i),
    [],
    'names both packages publish',
  )
  assert.deepEqual(
    named.filter((n) => !elements.includes(n)),
    [],
    'names that are not published elements',
  )
})
