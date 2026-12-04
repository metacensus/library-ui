import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { test } from 'node:test'
import { FAMILIES, FAMILY_OF } from '@metacensus/library-ui/families'
const root = join(import.meta.dirname, '..')

/** Each package's entries that are input to a consumer's toolchain: nothing
 *  a page renders. */
const NOT_ELEMENTS = {
  'packages/library-ui': new Set([
    './families',
    './pdf/anchor',
    './pdf/anchor.schema.json',
    './pdf-assets/*',
    './theme.css',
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

const RULE = new RegExp(
  String.raw`^\s*export const rule =\s*('[^'\\\n]*'|"[^"\\\n]*");?$`,
  'm',
)

/** A page's `rule`: `undefined` when it exports none, `null` when it is not
 *  one non-empty string literal. */
function ruled(source) {
  const exports = source.match(/^\s*export\b[^=\n]*\brule\b/gm)
  if (!exports) return undefined
  if (exports.length > 1) return null
  const rule = source.match(RULE)?.[1].slice(1, -1)
  return rule?.trim() ? rule : null
}

/** The page file name an element's published name gives. */
const slug = (name) =>
  name
    .split('/')
    .at(-1)
    .replace(/[._]/g, '-')
    .replace(/(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/g, '-')
    .toLowerCase()

/** The topical pages metacensus/library-ui#190's Tasks 2 to 4 retire; its
 *  Task 7 deletes the list. Every other page is an element's catalogue page. */
const TOPICAL = Object.freeze([
  'chrome.astro',
  'citation.astro',
  'controls.astro',
  'css.astro',
  'data.astro',
  'display.astro',
  'forms.astro',
  'marks.astro',
  'organization.astro',
  'pdf.astro',
  'people.astro',
  'records.astro',
  'shell.astro',
  'states.astro',
  'tools.astro',
])

function shown() {
  const pages = join(root, 'sampler/src/pages')
  return readdirSync(pages)
    .filter((file) => file.endsWith('.astro') && file !== 'index.astro')
    .map((file) => {
      const source = readFileSync(join(pages, file), 'utf8')
      return { file, names: listed(source), rule: ruled(source) }
    })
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

test('ruled reads only one non-empty string literal', () => {
  const cases = [
    ["---\nexport const shows = ['a']\n---", undefined],
    ["export const rule = 'Use it.'", 'Use it.'],
    ["export const rule =\n  'Use it.'\n", 'Use it.'],
    ['export const rule = "It\'s used."', "It's used."],
    ["export const rule = 'Use it.';", 'Use it.'],
    ["  export const rule = 'Use it.'", 'Use it.'],
    ["export const rule: string = 'Use it.'", null],
    ["export const rule = ''", null],
    ["export const rule = '  '", null],
    ['export const rule = `Use it.`', null],
    ["export const rule = 'Use' + ' it.'", null],
    ["export const rule = 'Use it.' // why", null],
    ['export const rule = RULE', null],
    ["export let rule = 'Use it.'", null],
    ["const rule = 'Use it.'\nexport { rule }", null],
    ["export const rule = 'a'\nexport const rule = 'b'", null],
  ]
  for (const [source, rule] of cases) {
    assert.equal(ruled(source), rule, source)
  }
})

test('slug folds a published name into its page file name', () => {
  assert.deepEqual(
    [
      'DataTable',
      'pdf/PdfReader',
      'tokens.css',
      'Header.astro',
      'PDFReader',
      'useURLState',
      'STROKE_WIDTH',
    ].map(slug),
    [
      'data-table',
      'pdf-reader',
      'tokens-css',
      'header-astro',
      'pdf-reader',
      'use-url-state',
      'stroke-width',
    ],
  )
})

test('every page but a topical one is named for its element, and its rule is one string', () => {
  const pages = shown()
  assert.deepEqual(
    pages
      .filter(({ file, rule }) => TOPICAL.includes(file) && rule !== undefined)
      .map(({ file }) => file),
    [],
    'topical pages given a rule, to drop from TOPICAL',
  )
  const catalogue = pages.filter(({ file }) => !TOPICAL.includes(file))
  assert.deepEqual(
    catalogue.filter(({ rule }) => !rule).map(({ file }) => file),
    [],
    'pages with no rule, or one that is not one non-empty string literal',
  )
  assert.deepEqual(
    catalogue
      .filter(({ file, names }) => file !== `${slug(names?.[0] ?? '')}.astro`)
      .map(({ file }) => file),
    [],
    "pages not named for their first `shows` name's slug",
  )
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
    named.filter((n, i) => named.indexOf(n) !== i),
    [],
    'names more than one page shows',
  )
  assert.deepEqual(
    named.filter((n) => !elements.includes(n)),
    [],
    'names that are not published elements',
  )
})

/** The family of each published file with no family directory behind it. */
const UNHOUSED = [
  [/^(tokens|fonts|styles)\.css$/, 'foundations'],
  [/^pdf\.css$/, 'evidence'],
  [/^marks\/.+\.svg$/, 'brand'],
]

test('every published element of library-ui has one family, the one it lives in', async () => {
  const base = join(root, 'packages/library-ui')
  const not = NOT_ELEMENTS['packages/library-ui']
  const elements = await published('packages/library-ui', not)
  const lives = {}
  const index = readFileSync(join(base, 'src/index.ts'), 'utf8')
  for (const [, names, family, path] of index.matchAll(
    /^export (\*|\{[^}]*\}) from '\.\/([^/]+)\/([^']+)'/gm,
  )) {
    const bindings =
      names === '*'
        ? Object.keys(await import(join(base, 'dist', family, path)))
        : names
            .slice(1, -1)
            .split(',')
            .map((name) => name.trim())
            .filter((name) => name && !name.startsWith('type '))
    for (const name of bindings) lives[name] = family
  }
  const { exports } = JSON.parse(
    readFileSync(join(base, 'package.json'), 'utf8'),
  )
  for (const [entry, target] of Object.entries(exports)) {
    if (entry === '.' || not.has(entry) || !target.default) continue
    const family = target.default.split('/')[2]
    for (const name of Object.keys(await import(join(base, target.default)))) {
      lives[`${entry.slice(2)}/${name}`] = family
    }
  }
  for (const name of elements) {
    const [, family] = UNHOUSED.find(([pattern]) => pattern.test(name)) ?? []
    if (family) lives[name] = family
  }

  assert.deepEqual(Object.keys(FAMILY_OF).sort(), elements.sort())
  assert.deepEqual({ ...FAMILY_OF }, lives)
  const ids = FAMILIES.map(({ id }) => id)
  assert.deepEqual(
    Object.values(FAMILY_OF).filter((family) => !ids.includes(family)),
    [],
  )
})

/** Each source file under a sampler directory, as its path and its text. */
const sources = (dir) =>
  readdirSync(join(root, dir), { recursive: true })
    .filter((file) => /\.(astro|tsx?)$/.test(file))
    .map((file) => join(root, dir, file))
    .map((path) => ({ path, source: readFileSync(path, 'utf8') }))

test('every app component is composed by the app, or the layout', async () => {
  const core = join(root, 'packages/library-ui/dist')
  const entries = new Set(
    (
      await Promise.all(
        ['index.js', 'evidence/app/pdf/index.js'].map(
          (entry) => import(join(core, entry)),
        ),
      )
    ).flatMap(Object.keys),
  )
  const modules = readdirSync(core, { recursive: true }).filter(
    (file) => file.endsWith('.js') && file.split('/')[1] === 'app',
  )
  const components = new Set()
  for (const file of modules) {
    for (const name of Object.keys(await import(join(core, file)))) {
      if (/^[A-Z][a-z]/.test(name) && entries.has(name)) components.add(name)
    }
  }
  const imported = new Set(
    [...sources('sampler/src/app'), ...sources('sampler/src/layouts')]
      .flatMap(({ source }) => [
        ...source.matchAll(
          /import\s*\{([^}]*)\}\s*from\s*'@metacensus\/library-ui(?:\/pdf)?'/g,
        ),
      ])
      .flatMap(([, names]) => names.split(',').map((name) => name.trim())),
  )

  assert.ok(components.has('DataTable'))
  assert.deepEqual(
    [...components].filter((name) => !imported.has(name)),
    [],
    'app components neither the app nor the layout imports',
  )
})

/** The relative paths a source imports, or globs with `import.meta.glob`. */
const specifiers = (source) => [
  ...[...source.matchAll(/(?:from|import)\s*['"](\.[^'"]*)['"]/g)].map(
    ([, specifier]) => specifier,
  ),
  ...[...source.matchAll(/import\.meta\.glob\b[^(]*\(([^)]*)\)/g)].flatMap(
    ([, args]) => [...args.matchAll(/['"](\.[^'"]*)['"]/g)].map(([, s]) => s),
  ),
]

/** Each sampler source outside a directory that imports a module in it. */
function importers(dir) {
  const target = join(root, dir)
  return sources('sampler/src')
    .filter(({ path }) => !path.startsWith(target))
    .filter(({ path, source }) =>
      specifiers(source).some((specifier) =>
        join(dirname(path), specifier).startsWith(target),
      ),
    )
    .map(({ path }) => relative(root, path))
}

/** Each pretend app's page, with the sampler folders it imports besides the
 *  layouts and components every page uses. */
function appFolders() {
  const apps = join(root, 'sampler/src/pages/apps')
  const shared = new Set(['components', 'layouts'])
  return readdirSync(apps, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap(({ name }) => {
      const page = join(apps, name, 'index.astro')
      return specifiers(readFileSync(page, 'utf8'))
        .map((specifier) => relative(root, join(dirname(page), specifier)))
        .filter((path) => path.startsWith('sampler/src/'))
        .map((path) => path.split('/').slice(0, 3).join('/'))
        .filter((dir) => !shared.has(dir.split('/')[2]))
        .map((dir) => ({ dir, page: relative(root, page) }))
    })
}

test('only an app’s own page imports the app’s folder, so no other page loads it', () => {
  const folders = appFolders()
  assert.ok(folders.some(({ dir }) => dir === 'sampler/src/app'))
  for (const { dir, page } of folders) {
    assert.deepEqual(importers(`${dir}/`), [page], dir)
  }
})

test('every sketch and app page exports a non-empty title and summary', () => {
  const pages = join(root, 'sampler/src/pages')
  const files = [
    ...readdirSync(join(pages, 'sketches'))
      .filter((file) => file.endsWith('.astro') && file !== 'index.astro')
      .map((file) => join('sketches', file)),
    ...readdirSync(join(pages, 'apps'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => join('apps', name, 'index.astro')),
  ]
  assert.notEqual(files.length, 0)
  const exported = (source, name) =>
    new RegExp(
      String.raw`^export const ${name} =\s*(?:'[^'\n]*\S[^'\n]*'|"[^"\n]*\S[^"\n]*")`,
      'm',
    ).test(source)
  assert.deepEqual(
    files.filter((file) => {
      const source = readFileSync(join(pages, file), 'utf8')
      return !exported(source, 'title') || !exported(source, 'summary')
    }),
    [],
    'pages with no title or summary string',
  )
})

test('no layout imports a page, so each page hands the layout its own names', () => {
  assert.deepEqual(
    importers('sampler/src/pages/').filter((path) =>
      path.startsWith('sampler/src/layouts/'),
    ),
    [],
  )
})
