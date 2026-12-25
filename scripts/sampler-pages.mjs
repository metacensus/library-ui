// Checks the sampler's built pages as text: the catalogue pages, the home
// page's index of them, and the set of pages built. Run by `packed`, which
// builds the sampler, with SAMPLER_DIST naming its `dist/`; to run it by hand,
// build the sampler (`astro build --root sampler`) and point SAMPLER_DIST at
// `sampler/dist`.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { env } from 'node:process'
import { test } from 'node:test'
import { FAMILIES, FAMILY_OF } from '@metacensus/library-ui/families'
import { exported, listed } from '../sampler/src/pages.ts'

const root = join(import.meta.dirname, '..')
const dist = env.SAMPLER_DIST
assert.ok(dist, 'SAMPLER_DIST names the built sampler')

const VOID = new Set(
  'area base br col embed hr img input link meta source track wbr'.split(' '),
)
const RAW = new Set(['script', 'style'])
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const decode = (text) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, name) => {
    if (name[0] !== '#') return ENTITIES[name] ?? whole
    return String.fromCodePoint(
      name[1].toLowerCase() === 'x'
        ? parseInt(name.slice(2), 16)
        : Number(name.slice(1)),
    )
  })

/** The element tree of a built page: `{ tag, attrs, children, text }`, where
 *  `text` is the element's text with its whitespace collapsed. */
function parse(html) {
  const top = { tag: '#root', attrs: {}, children: [], parent: null }
  let at = top
  const token =
    /<!--[\s\S]*?-->|<!\w[^>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+|<)/g
  for (let match; (match = token.exec(html));) {
    const [, closing, name, rest, text] = match
    if (text !== undefined) {
      if (text !== '<') at.children.push(decode(text))
    } else if (name && closing) {
      for (let node = at; node.parent; node = node.parent) {
        if (node.tag === name.toLowerCase()) {
          at = node.parent
          break
        }
      }
    } else if (name) {
      const tag = name.toLowerCase()
      const attrs = {}
      for (const [, key, a, b, c] of rest.matchAll(
        /([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g,
      )) {
        attrs[key.toLowerCase()] = decode(a ?? b ?? c ?? '')
      }
      const node = { tag, attrs, children: [], parent: at }
      at.children.push(node)
      if (VOID.has(tag) || rest.trimEnd().endsWith('/')) continue
      at = node
      if (RAW.has(tag)) {
        const end = html.indexOf(`</${tag}`, token.lastIndex)
        token.lastIndex = end < 0 ? html.length : end
      }
    }
  }
  return top
}

const elements = (node) => node.children.filter((child) => child.tag)
const text = (node) =>
  node.tag ? node.children.map(text).join('').replace(/\s+/g, ' ').trim() : node
const find = (node, test) => {
  for (const child of elements(node)) {
    if (test(child)) return child
    const found = find(child, test)
    if (found) return found
  }
}
const findAll = (node, test) =>
  elements(node).flatMap((child) => [
    ...(test(child) ? [child] : []),
    ...findAll(child, test),
  ])
const classes = (node) => (node.attrs.class ?? '').split(/\s+/)
const direct = (node, tag) =>
  elements(node).filter((child) => child.tag === tag)
const texts = (nodes) => nodes.map(text)

/** The path of each page the sampler builds, `/` among them. */
const pages = readdirSync(dist, { recursive: true })
  .filter((file) => file.endsWith('.html'))
  .map((file) => `/${file}`.replace(/index\.html$/, ''))
  .sort()
const page = (path) =>
  parse(readFileSync(join(dist, path, 'index.html'), 'utf8'))

/** Each element's catalogue page, read from its source as the contract writes it. */
const sources = join(root, 'sampler/src/pages')
const catalogue = readdirSync(sources)
  .filter((file) => file.endsWith('.astro') && file !== 'index.astro')
  .map((file) => {
    const source = readFileSync(join(sources, file), 'utf8')
    const element = listed(source)[0]
    return {
      path: `/${file.slice(0, -'.astro'.length)}`,
      element,
      family: FAMILIES.find(({ id }) => id === FAMILY_OF[element]).name,
      rule: exported(source, 'rule'),
      sections: ['Variants', 'States'].filter((heading) =>
        source.includes(`slot="${heading.toLowerCase()}"`),
      ),
    }
  })

test('the sampler builds pages', () => {
  assert.notEqual(pages.length, 0)
})

test('no built page is under /apps/ or /sketches/', () => {
  assert.deepEqual(
    pages.filter((path) => /^\/(apps|sketches)\//.test(path)),
    [],
  )
})

test('every catalogue page is built', () => {
  assert.ok(catalogue.length > 0)
  for (const { path } of catalogue) assert.ok(pages.includes(`${path}/`), path)
})

for (const { path, element, family, rule, sections } of catalogue) {
  test(`${path} renders ${element}'s catalogue page, beside the catalogue`, () => {
    const root = page(path)
    const mains = findAll(root, (node) => node.tag === 'main')
    assert.equal(mains.length, 1, 'the page has one main')
    const main = mains[0]
    const heads = direct(main, 'header').filter((node) =>
      classes(node).includes('catalogue-head'),
    )
    assert.equal(heads.length, 1, 'the page has one catalogue head')
    const children = elements(heads[0])
    assert.deepEqual(texts(direct(heads[0], 'h1')), [element])
    const h1 = children.findIndex((node) => node.tag === 'h1')
    assert.ok(classes(children[h1 - 1] ?? {}).includes('family'))
    assert.equal(text(children[h1 - 1]), family)
    assert.ok(classes(children[h1 + 1] ?? {}).includes('rule'))
    assert.equal(text(children[h1 + 1]), rule)
    const blocks = direct(main, 'section')
    assert.deepEqual(
      blocks.flatMap((section) => texts(direct(section, 'h2'))),
      sections,
    )
    for (const section of blocks) {
      const examples = direct(section, 'section')
      assert.ok(
        examples.length > 0,
        `${section.attrs.id ?? 'a section'} holds examples`,
      )
      assert.equal(
        examples.flatMap((example) =>
          direct(example, 'header')
            .filter((bar) => classes(bar).includes('example-bar'))
            .flatMap((bar) => findAll(bar, (node) => node.tag === 'h3')),
        ).length,
        examples.length,
      )
    }

    const navs = findAll(
      root,
      (node) => node.tag === 'nav' && node.attrs['aria-label'] === 'Catalogue',
    )
    assert.equal(navs.length, 1)
    const nav = navs[0]
    const folds = findAll(nav, (node) => node.tag === 'details')
    assert.deepEqual(
      texts(findAll(nav, (node) => node.tag === 'summary')),
      FAMILIES.map(({ name }) => name),
    )
    assert.deepEqual(
      folds
        .filter((details) => 'open' in details.attrs)
        .flatMap((details) => texts(direct(details, 'summary'))),
      [family],
    )
    assert.deepEqual(
      texts(findAll(nav, (node) => node.attrs['aria-current'] === 'page')),
      [element],
    )
    assert.equal(
      findAll(
        root,
        (node) => node.tag === 'nav' && node.attrs['aria-label'] === 'Sampler',
      ).length,
      0,
    )
  })
}

test('/ lists every catalogue page under its family, in FAMILIES order, by name', () => {
  const root = page('/')
  const index = find(root, (node) => node.attrs.id === 'elements')
  const families = direct(index, 'section')
  assert.deepEqual(
    families.flatMap((family) => texts(direct(family, 'h2'))),
    FAMILIES.map(({ name }) => name),
  )
  for (const [i, { name }] of FAMILIES.entries()) {
    const pages = catalogue
      .filter(({ family }) => family === name)
      .sort((a, b) => a.element.localeCompare(b.element))
    const cards = findAll(
      families[i],
      (node) => node.tag === 'a' && 'href' in node.attrs,
    )
    assert.deepEqual(
      cards.flatMap((card) =>
        texts(findAll(card, (node) => node.tag === 'h3')),
      ),
      pages.map(({ element }) => element),
    )
    for (const [j, { path, rule }] of pages.entries()) {
      assert.equal(cards[j].attrs.href, path)
      assert.deepEqual(texts(findAll(cards[j], (node) => node.tag === 'p')), [
        rule,
      ])
    }
  }
})
