import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const root = join(import.meta.dirname, '..')
const src = join(root, 'packages/library-ui/src')
const dist = join(root, 'packages/library-ui/dist')
const ui = await import('@metacensus/library-ui')

const files = (dir, keep) =>
  readdirSync(dir, { recursive: true }).filter((file) => keep(file))

const icons = files(join(src, 'glyphs/icons'), (file) =>
  file.endsWith('Icon.tsx'),
).map((file) => file.replace(/\.tsx$/, ''))

/** The icons whose svg carries a class of its own. */
const SPECIAL = { KeysIcon: 'mc-keys', SealIcon: 'mc-seal' }

test('the library has icons, each one file named for its export', () => {
  assert.ok(icons.length > 0)
  for (const name of icons) assert.equal(typeof ui[name], 'function', name)
  assert.deepEqual(
    Object.keys(ui)
      .filter((name) => name.endsWith('Icon') && name !== 'AudienceIcon')
      .sort(),
    [...icons].sort(),
    'exported icons beside the files in glyphs/icons',
  )
})

for (const name of icons) {
  test(`${name} is an SVG in currentColor that names its source and its label`, async () => {
    const Icon = ui[name]
    assert.match(Icon.source, /^(Lucide [a-z0-9-]+|drawn here)$/)

    const plain = renderToStaticMarkup(h(Icon))
    const attrs = (markup) => {
      const open = markup.match(/^<svg([^>]*)>/)?.[1] ?? ''
      return Object.fromEntries(
        [...open.matchAll(/ ([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]),
      )
    }
    assert.deepEqual(attrs(plain), {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      class: SPECIAL[name] ? `mc-icon ${SPECIAL[name]}` : 'mc-icon',
    })
    assert.match(plain, /<path d="[^"]+"[^>]*><\/path>/)
    assert.doesNotMatch(
      plain,
      /<(text|title)\b|fill="(?!none|currentColor)|stroke="(?!currentColor|none)/,
    )

    const named = attrs(
      renderToStaticMarkup(h(Icon, { label: 'Close', className: 'x' })),
    )
    assert.equal(named.role, 'img')
    assert.equal(named['aria-label'], 'Close')
    assert.equal(named['aria-hidden'], undefined)
    assert.equal(
      named.class,
      SPECIAL[name] ? `mc-icon ${SPECIAL[name]} x` : 'mc-icon x',
    )
    assert.equal(Icon.displayName, name)

    // A caller's props never override the switch.
    for (const props of [
      { 'aria-hidden': false },
      { 'aria-label': 'Nope' },
      { label: '' },
    ]) {
      const bare = attrs(renderToStaticMarkup(h(Icon, props)))
      assert.equal(bare['aria-hidden'], 'true', JSON.stringify(props))
      assert.equal(bare.role, undefined, JSON.stringify(props))
    }
  })
}

test('the icon files in dist are the ones in source', () => {
  const built = files(join(dist, 'glyphs/icons'), (file) =>
    file.endsWith('Icon.js'),
  )
  assert.deepEqual(built.sort(), icons.map((name) => `${name}.js`).sort())
})

const sources = (...extensions) =>
  ['library-ui', 'library-ui-astro'].flatMap((pkg) => {
    const dir = join(root, 'packages', pkg, 'src')
    return files(dir, (file) => extensions.some((e) => file.endsWith(e))).map(
      (file) => ({
        file: `${pkg}/src/${file}`,
        text: readFileSync(join(dir, file), 'utf8'),
      }),
    )
  })

/** Source that draws an SVG that is no icon: a page's marks, placed from the
 *  quads of a PDF, a chart legend's key and a chart's frame. */
const NOT_ICONS = [
  'library-ui/src/evidence/app/pdf/marks.tsx',
  'library-ui/src/charts/Legend.tsx',
  'library-ui/src/charts/app/ChartFrame.tsx',
]

test("no inline svg in package source but the glyphs, a PDF overlay, a chart legend's key and a chart's frame", () => {
  const inline = sources('.tsx', '.ts', '.astro')
    .filter(({ text }) => /<svg\b/.test(text))
    .map(({ file }) => file)
    .filter(
      (file) =>
        !/^library-ui\/src\/glyphs\//.test(file) && !NOT_ICONS.includes(file),
    )
  assert.deepEqual(inline, [])
  assert.ok(sources('.tsx').some(({ file }) => NOT_ICONS.includes(file)))
})

/** Arrows, mathematical and misc arrows, geometric shapes, miscellaneous
 *  symbols and dingbats (which hold every check and cross), the multiplication
 *  sign and the n-ary times operator, the single angle quotes and the minus
 *  sign. */
const GLYPH = /[×←-⇿■-◿☀-➿⟰-⟿⤀-⥿⨯⬀-⯿‹›−]/u
/** The source that reads ‹ › − in a PDF's text, by path; it is exempt for those three only. */
const READS_PDF_TEXT = [
  'library-ui/src/evidence/pdf/text.ts',
  'library-ui/src/evidence/pdf/locate.ts',
]

/** The named HTML entities for characters in GLYPH. */
const NAMED = {
  lsaquo: '‹',
  rsaquo: '›',
  minus: '−',
  times: '×',
  larr: '←',
  uarr: '↑',
  rarr: '→',
  darr: '↓',
  harr: '↔',
  crarr: '↵',
  lArr: '⇐',
  uArr: '⇑',
  rArr: '⇒',
  dArr: '⇓',
  hArr: '⇔',
  loz: '◊',
  spades: '♠',
  clubs: '♣',
  hearts: '♥',
  diams: '♦',
  check: '✓',
  cross: '✗',
}

const codePoint = (code, fallback) =>
  code <= 0x10ffff ? String.fromCodePoint(code) : fallback

/** The text with CSS escapes, JS escapes (`\u`, `\u{}`, `\x`) and HTML numeric
 *  and named entities decoded. */
const unescaped = (text) =>
  text
    .replace(
      /\\(?:u\{([0-9a-f]{1,6})\}|u([0-9a-f]{4})|x([0-9a-f]{2})|([0-9a-f]{1,6})[ \t\r\n\f]?)/gi,
      (all, a, b, c, d) => codePoint(parseInt(a ?? b ?? c ?? d, 16), all),
    )
    .replace(/&#(?:x([0-9a-f]+)|(\d+));?/gi, (all, hex, dec) =>
      codePoint(hex ? parseInt(hex, 16) : Number(dec), all),
    )
    .replace(/&(\w+);/g, (all, name) => NAMED[name] ?? all)

const glyphs = (text) => [...unescaped(text)].filter((c) => GLYPH.test(c))

const PDF_TEXT_GLYPH = /[‹›−]/u

/** The glyphs a source file may not hold: those of its text, less ‹ › − where
 *  the file reads a PDF's text. */
const refused = (file, text) =>
  glyphs(
    file.endsWith('.css') ? text.replace(/\/\*.*?\*\//gs, '') : text,
  ).filter((c) => !READS_PDF_TEXT.includes(file) || !PDF_TEXT_GLYPH.test(c))

test('glyphs finds a character used as an icon, spelled or escaped, and no other', () => {
  for (const c of ['→', '✓', '✕', '×', '◉', '⚙', '‹', '›', '−']) {
    assert.deepEqual(glyphs(`a ${c} b`), [c], c)
  }
  assert.deepEqual(glyphs("content: '\\2192'"), ['→'])
  assert.deepEqual(glyphs("content: '\\2039'"), ['‹'])
  assert.deepEqual(glyphs("'\\u203A' '\\u{2212}'"), ['›', '−'])
  assert.deepEqual(glyphs("'\\xD7'"), ['×'])
  assert.deepEqual(glyphs('&#x2212 &#8250'), ['−', '›'])
  assert.deepEqual(glyphs('&#x2039; &#8250; &minus; &lsaquo;'), [
    '‹',
    '›',
    '−',
    '‹',
  ])
  assert.deepEqual(glyphs("'\\u2713'"), ['✓'])
  assert.deepEqual(glyphs("'\\u{1F600}\\u{2715}'"), ['✕'])
  assert.deepEqual(glyphs("an em dash —, an ellipsis …, ·, '\\27'"), [])
})

test('no arrow, dingbat, geometric shape, check, multiplication, angle quote or minus character in package source or a CSS content value', () => {
  const files = sources('.ts', '.tsx', '.astro', '.mjs', '.css')
  const found = files.flatMap(({ file, text }) =>
    refused(file, text).length ? [file] : [],
  )
  assert.deepEqual(found, [])
  for (const path of READS_PDF_TEXT) {
    const source = files.find(({ file }) => file === path)
    assert.ok(source, `${path} is not a source file`)
    assert.ok(
      [...unescaped(source.text)].some((c) => PDF_TEXT_GLYPH.test(c)),
      `${path} no longer holds ‹ › or −, so it needs no exemption`,
    )
  }
})

test('a file that reads a PDF is exempt for ‹ › − only', () => {
  const [path] = READS_PDF_TEXT
  assert.deepEqual(refused(path, "'‹' '\\u203A' '&minus;'"), [])
  assert.deepEqual(refused(path, "'\\u2192' '✓' '\\2713'"), ['→', '✓', '✓'])
  assert.deepEqual(refused('other.ts', "'‹'"), ['‹'])
})
