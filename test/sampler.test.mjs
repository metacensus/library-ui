import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { test } from 'node:test'
import { FAMILY_OF } from '@metacensus/library-ui/families'
import { exported, slug } from '../sampler/src/pages.ts'
const root = join(import.meta.dirname, '..')

/** Each package's entries that are input to a consumer's toolchain: nothing
 *  a page renders. */
const NOT_ELEMENTS = {
  'packages/library-ui': new Set([
    './families',
    './plugin',
    './plugin/vite',
    './pdf/anchor',
    './pdf/anchor.schema.json',
    './pdf/locate',
    './pdf/ocr',
    './pdf/text',
    './pdf-assets/*',
    './theme.css',
    './package.json',
  ]),
  'packages/library-ui-astro': new Set([
    './route-inventory',
    './site-policy',
    './links',
    './sitemap',
    './package.json',
  ]),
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
  String.raw`^export const shows = \[\s*${NAME}(?:\s*,\s*${NAME})*\s*,?\s*\](?: satisfies [^;\n]+)?;?$`,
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
    ["export const shows = ['a'] satisfies (keyof typeof b)[]\n", ['a']],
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
      'organization/organizationJsonLd',
    ].map(slug),
    [
      'data-table',
      'pdf-reader',
      'tokens-css',
      'header-astro',
      'pdf-reader',
      'use-url-state',
      'stroke-width',
      'organization-organization-json-ld',
    ],
  )
})

test('no two names with a family fold to one slug', () => {
  const slugs = Object.keys(FAMILY_OF).map(slug)
  assert.deepEqual(
    Object.keys(FAMILY_OF).filter((name, i) => slugs.indexOf(slug(name)) !== i),
    [],
  )
})

test('every page is named for its element, and its rule is one string', () => {
  const pages = shown()
  assert.deepEqual(
    pages.filter(({ rule }) => !rule).map(({ file }) => file),
    [],
    'pages with no rule, or one that is not one non-empty string literal',
  )
  assert.deepEqual(
    pages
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

test('every page’s element has a family, and every name with one is on a page', () => {
  const pages = shown()
  const named = pages.flatMap(({ names }) => names ?? [])
  assert.deepEqual(
    pages.filter(({ names }) => !FAMILY_OF[names?.[0]]).map(({ file }) => file),
    [],
    'pages whose element has no family in FAMILY_OF',
  )
  assert.deepEqual(
    Object.keys(FAMILY_OF).filter((name) => !named.includes(name)),
    [],
    'names with a family that no page shows',
  )
})

/** The family of each published file with no family directory behind it. */
const UNHOUSED = [
  [/^(tokens|fonts|styles)\.css$/, 'ground'],
  [/^pdf\.css$/, 'evidence'],
  [/^marks\/.+\.svg$/, 'glyphs'],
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
})

/** Each source file under a sampler directory, as its path and its text. */
const sources = (dir) =>
  readdirSync(join(root, dir), { recursive: true })
    .filter((file) => /\.(astro|tsx?)$/.test(file))
    .map((file) => join(root, dir, file))
    .map((path) => ({ path, source: readFileSync(path, 'utf8') }))

const OURS = String.raw`@metacensus\/library-ui(?:-astro)?(?=['"/?])(?:\/[^'"?]*)?`
const USES = new RegExp(
  String.raw`\b(import|export)\s+(type\s+)?(?:([^;'"]*?)\s+from\s+)?['"](${OURS})`,
  'g',
)

/** What a source takes from either package, spelled as `published` spells it:
 *  `names` are bindings like `pdf/PdfReader` and files like `pdf.css`, and
 *  `wholes` are the entries taken whole, by a `*` clause. Comments and
 *  type-only imports take nothing. */
function used(text) {
  const source = text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"\w])\/\/.*$/gm, '$1')
  const names = new Set()
  const wholes = new Set()
  for (const [, , type, clause = '', from] of source.matchAll(USES)) {
    if (type) continue
    const sub = from.replace(/^@metacensus\/library-ui(?:-astro)?\/?/, '')
    if (sub.includes('.')) names.add(sub)
    else if (clause.includes('*')) wholes.add(sub)
    for (const binding of clause.match(/\{([^}]*)\}/)?.[1].split(',') ?? []) {
      const bare = binding.trim()
      if (!bare || /^type\s/.test(bare)) continue
      names.add(
        sub ? `${sub}/${bare.split(/\s+as\s+/)[0]}` : bare.split(/\s+as\s+/)[0],
      )
    }
  }
  return { names, wholes }
}

test('used reads what a source takes from either package', () => {
  const lib = '@metacensus/library-ui'
  const take = (source) => {
    const { names, wholes } = used(source)
    return { names: [...names].sort(), wholes: [...wholes].sort() }
  }
  const cases = [
    [`import { A, B as C } from '${lib}'`, ['A', 'B'], []],
    [`import type { A } from '${lib}'`, [], []],
    [`import { type A, B } from '${lib}'`, ['B'], []],
    [`import { A } from "${lib}"`, ['A'], []],
    [`import { PdfReader } from '${lib}/pdf'`, ['pdf/PdfReader'], []],
    [`import '${lib}/pdf.css'`, ['pdf.css'], []],
    [`import { A } from '${lib}-astro'`, ['A'], []],
    [`export { X } from '${lib}'`, ['X'], []],
    [`import * as x from '${lib}/pdf'`, [], ['pdf']],
    [`export * from '${lib}/pdf'`, [], ['pdf']],
    [`export * as x from '${lib}/pdf'`, [], ['pdf']],
    [`import { A } from '${lib}x'`, [], []],
    [`import { A } from '${lib}-astrox'`, [], []],
    [`// import { A } from '${lib}'`, [], []],
    [`/* import { A } from '${lib}' */`, [], []],
  ]
  for (const [source, names, wholes] of cases) {
    assert.deepEqual(take(source), { names, wholes }, source)
  }
})

test('every exported element is used by Review desk or listed as catalog-only', async () => {
  const exportedElements = new Set(
    (
      await Promise.all(
        Object.entries(NOT_ELEMENTS).map(([dir, not]) => published(dir, not)),
      )
    ).flat(),
  )
  const app = [
    ...sources('sampler/src/review-desk').map(({ source }) => source),
    readFileSync(join(root, 'sampler/src/pages/app/index.astro'), 'utf8'),
  ].map(used)
  const entryOf = (name) => name.slice(0, Math.max(name.lastIndexOf('/'), 0))
  const imported = (name) =>
    app.some(
      ({ names, wholes }) =>
        names.has(name) || (!name.includes('.') && wholes.has(entryOf(name))),
    )
  const catalogOnly = JSON.parse(
    readFileSync(join(root, 'sampler/src/catalog-only.json'), 'utf8'),
  )

  assert.deepEqual(
    [...exportedElements].filter(
      (name) => !imported(name) && !Object.hasOwn(catalogOnly, name),
    ),
    [],
    'exported elements neither the app imports nor the catalog-only list names',
  )
  assert.deepEqual(
    Object.keys(catalogOnly).filter((name) => imported(name)),
    [],
    'listed as catalog-only, yet the app imports it',
  )
  assert.deepEqual(
    Object.keys(catalogOnly).filter((name) => !exportedElements.has(name)),
    [],
    'listed as catalog-only, yet no longer exported',
  )
  assert.deepEqual(
    Object.entries(catalogOnly)
      .filter(([, reason]) => typeof reason !== 'string' || !reason.trim())
      .map(([name]) => name),
    [],
    'catalog-only entries with no reason',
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

test('the app’s page exports a non-empty title and summary', () => {
  const source = readFileSync(
    join(root, 'sampler/src/pages/app/index.astro'),
    'utf8',
  )
  for (const name of ['title', 'summary']) {
    assert.ok(exported(source, name)?.trim(), `the app's ${name}`)
  }
})

test('no layout imports a page, so each page hands the layout its own names', () => {
  assert.deepEqual(
    importers('sampler/src/pages/').filter((path) =>
      path.startsWith('sampler/src/layouts/'),
    ),
    [],
  )
})

test('the UX overhaul’s findings each name their group, once, the library’s by impact and then the Review desk’s', async () => {
  const { FINDINGS, GROUPS, groupOf } =
    await import('../sampler/src/ux-overhaul/findings.ts')
  const rank = { high: 0, medium: 1, low: 2 }
  const order = FINDINGS.map((f) => [
    groupOf(f) === 'R' ? 1 : 0,
    rank[f.impact],
  ])
  const sorted = order.toSorted(([a, b], [c, d]) => a - c || b - d)
  assert.deepEqual(order, sorted)
  for (const { id } of FINDINGS)
    assert.match(id, new RegExp(`^(${Object.keys(GROUPS).join('|')})-\\d+$`))
  const ids = FINDINGS.map(({ id }) => id)
  assert.equal(new Set(ids).size, ids.length)
})

test('each UX overhaul finding has an outcome, and each change its pull request, before and after, and keep-or-revert line', async () => {
  const { FINDINGS } = await import('../sampler/src/ux-overhaul/findings.ts')
  for (const { id, outcome, pr, before, after, keep, revert } of FINDINGS) {
    assert.ok(outcome, id)
    assert.ok(before, `${id}: before`)
    if (outcome.disposition === 'not taken') {
      assert.ok(outcome.reason, `${id}: reason`)
      continue
    }
    assert.ok(pr?.length, `${id}: pull request`)
    assert.ok(after, `${id}: after`)
    assert.ok(keep, `${id}: keep`)
    assert.ok(revert?.commits.length, `${id}: revert`)
    for (const sha of revert.commits) assert.match(sha, /^[0-9a-f]{7}$/, id)
    for (const file of revert.conflicts)
      assert.ok(existsSync(join(root, file)), `${id}: ${file}`)
  }
})

test('each UX overhaul public API change names its findings, its component, and a name that component’s source or stylesheet holds', async () => {
  const { FINDINGS, PUBLIC_API } =
    await import('../sampler/src/ux-overhaul/findings.ts')
  const ids = new Set(FINDINGS.map(({ id }) => id))
  const read = (path) =>
    readFileSync(join(root, 'packages/library-ui/src', path), 'utf8')
  const sheets = Object.fromEntries(
    ['tokens.css', 'theme.css', 'styles.css'].map((file) => [
      file,
      read(`css/${file}`),
    ]),
  )
  const source = readdirSync(join(root, 'packages/library-ui/src'), {
    recursive: true,
  })
    .filter((file) => /\.tsx?$/.test(file))
    .map(read)
    .join('\n')
  const index = read('index.ts')
  for (const { component, name, findings } of PUBLIC_API) {
    assert.ok(findings.length, name)
    for (const id of findings) assert.ok(ids.has(id), `${name}: ${id}`)
    for (const part of component.split(', '))
      assert.ok(
        part in sheets || new RegExp(`\\b${part}\\b`).test(index),
        `${name}: ${part}`,
      )
    const holder = sheets[component] ?? `${sheets['styles.css']}\n${source}`
    for (const word of name.match(/--[\w-]+|\.?mc-[\w-]+|:hover|[A-Za-z]\w*/g))
      assert.ok(holder.includes(word), `${component} ${name}: ${word}`)
  }
})

test('each UX overhaul finding’s sampler paths name a page and its example, or a Review desk route', async () => {
  const { FINDINGS } = await import('../sampler/src/ux-overhaul/findings.ts')
  const route =
    /^\/app\/#\/(topics(\/t-\d+(\/(evidence|votes|protocol|history|report|audit|papers\/pa-\d+))?)?|people|settings)$/
  for (const { id, see } of FINDINGS) {
    for (const path of see) {
      if (path.startsWith('/app/')) {
        assert.match(path, route, `${id}: ${path}`)
        continue
      }
      const [, page, example] = /^\/([a-z0-9-]+)#(.+)$/.exec(path) ?? []
      assert.ok(page, `${id}: ${path} is /<page>#<example>`)
      const source = readFileSync(
        join(root, `sampler/src/pages/${page}.astro`),
        'utf8',
      )
      assert.ok(source.includes(`id="${example}"`), `${id}: ${path}`)
    }
  }
})
