// Renders the package as an Astro page would at build time: on the server, with
// no client directive and no browser. Runs against the built `dist`.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { hex, resolve as paints } from './tokens.mjs'
import { createElement as h, Fragment } from 'react'
import { compile } from 'tailwindcss'
// Loaded before the guards below: the Popover's portal imports react-dom and
// the composite controls import React Aria, and both probe for `window` as they
// load, not as they render.
import 'react-dom'
import 'react-aria-components/Menu'
import 'react-aria-components/Table'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { FAMILIES } from '@metacensus/library-ui/families'
import { longDate } from '@metacensus/library-ui'
import { FOOTER_COLUMNS, HEADER_LINKS } from '@metacensus/library-ui/site-links'

// A browser global read while rendering throws. React Aria alone, with its
// strings package `@internationalized`, may probe for one, on a line reading
// `typeof <name>`, and it answers as on a server.
const probes = (frame, name) => {
  const at = /\(?((?:file:\/\/)?\/[^()]+):(\d+):\d+\)?$/.exec(frame)
  if (!at) return false
  const path = at[1].startsWith('file:') ? fileURLToPath(at[1]) : at[1]
  if (!/\/node_modules\/(react-aria|@internationalized)\//.test(path))
    return false
  const line = readFileSync(path, 'utf8').split('\n')[at[2] - 1]
  return new RegExp(`typeof\\s+${name}\\b`).test(line)
}
for (const name of [
  'window',
  'document',
  'localStorage',
  'sessionStorage',
  'matchMedia',
]) {
  Object.defineProperty(globalThis, name, {
    get() {
      if (probes(new Error().stack.split('\n')[2], name)) return undefined
      throw new Error(`${name} read during render`)
    },
  })
}

const ui = await import('@metacensus/library-ui')
const read = (path) => readFileSync(join(import.meta.dirname, path), 'utf8')

const nav = h(ui.Nav, {
  links: [
    { href: '/a', label: 'A', current: true },
    { href: '/b', label: 'B' },
  ],
})

test('marks and chrome render to static HTML with no script', () => {
  const html = renderToString(
    h(
      'div',
      null,
      h(ui.Header, { nav, actions: h(ui.Button, { href: '/go' }, 'Go') }),
      h(ui.MetaCensusMark),
      h(ui.MetaCensusLockup, { variant: 'solid' }),
      h(ui.MetaCensusArrow),
      h(ui.LogoArrowMorph, { progress: 0.5 }),
      h(ui.Footer, { tagline: 'Tag' }, h('a', { href: '/c' }, 'C')),
    ),
  )
  assert.doesNotMatch(html, /<script|<text/)
  assert.match(html, /<header[^>]*>.*<nav[^>]*aria-label="Main"/s)
  assert.match(html, /aria-current="page"/)
  assert.match(html, /<footer/)
})

// The app layer's chrome, whose extras wait for hydration, still gives a
// reader with no JavaScript its content.
const APP_CHROME = {
  PageHeader: {
    props: {
      title: 'Task 4',
      breadcrumb: [{ href: '/t', label: 'Tasks' }],
      status: h(ui.Chip, null, 'Open'),
      description: 'Check the data',
      action: h(ui.Button, null, 'Save'),
    },
    text: ['Task 4', 'Tasks', 'Open', 'Check the data', 'Save'],
    label: ['Breadcrumb'],
  },
  Rail: {
    props: { sections: [{ href: '/s', label: 'Section' }], footer: 'Help' },
    text: ['Section', 'Help'],
  },
  HoverRail: {
    props: {
      sections: [{ href: '/s', label: 'Section', icon: 'Icon' }],
      footer: 'Help',
    },
    text: ['Section', 'Help'],
  },
  SectionShell: {
    props: {
      rail: 'Rail',
      links: [{ href: '/l', label: 'Link' }],
      children: 'Content',
    },
    text: ['Rail', 'Link', 'Content'],
  },
}

test('the app chrome renders its content with no script', () => {
  for (const [name, { props, text: shown = [], label = [] }] of Object.entries(
    APP_CHROME,
  )) {
    const html = renderToString(h(ui[name], props))
    assert.doesNotMatch(html, /<script/, name)
    for (const content of shown)
      assert.ok(text(html).includes(content), `${name} shows ${content}`)
    for (const content of label)
      assert.ok(
        html.includes(`aria-label="${content}"`),
        `${name} is labelled ${content}`,
      )
  }
})

test('Footer renders a given brand in place of the default lockup', () => {
  const lockup = /<svg[^>]*aria-label="MetaCensus"/
  const given = renderToString(
    h(ui.Footer, { brand: h('b', { id: 'mine' }, 'Mine') }),
  )
  assert.match(given, /<div class="mc-footer-brand"><b id="mine">Mine<\/b>/)
  assert.doesNotMatch(given, lockup)
  assert.match(renderToString(h(ui.Footer)), lockup)
})

const text = (html) => html.replace(/<!-- -->|<[^>]+>/g, '')
const hrefs = (html) =>
  [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1])
const currentLinks = (html) =>
  [
    ...html.matchAll(
      /<a [^>]*aria-current="page"[^>]*>(?:<span[^>]*>)*([^<]+)</g,
    ),
  ].map((m) => m[1])

// What a client router's `useLinkProps` hands an anchor, its own `href` among
// it, which the element must override.
const routed = (href) => ({
  href: '/wrong',
  rel: 'next',
  'data-router': href,
  onClick() {},
})

// Each static component's props, and the content a reader with no JavaScript
// must get: `text` in the markup's text, `label` as an `aria-label`.
const STATIC = {
  MetaCensusMark: { label: ['MetaCensus'] },
  MetaCensusCeremonialMark: { label: ['MetaCensus'] },
  MetaCensusDiamond: { props: { title: 'Diamond' }, label: ['Diamond'] },
  MetaCensusLockup: { label: ['MetaCensus'] },
  MetaCensusWordmark: { label: ['MetaCensus'] },
  EvidenceConsensus: { label: ['MetaCensus'] },
  MetaCensusArrow: { props: { title: 'Onward' }, label: ['Onward'] },
  LogoArrowMorph: {
    props: { progress: 0.5 },
    label: ['Evidence becomes consensus'],
  },
  Header: {
    props: {
      nav: h(ui.Nav, { links: [{ href: '/r', label: 'Research' }] }),
      actions: h(ui.Button, { href: '/d' }, 'Donate'),
    },
    text: ['Research', 'Donate'],
  },
  Footer: {
    props: {
      tagline: 'A tagline',
      children: h('a', { href: '/c' }, 'Contact'),
    },
    text: ['A tagline', 'Contact'],
  },
  Nav: {
    props: { links: [{ href: '/r', label: 'Research' }] },
    text: ['Research'],
  },
  NavCount: {
    props: { count: 3, countLabel: '3 waiting' },
    text: ['3', '3 waiting'],
  },
  FoldToggle: { props: { children: () => 'Menu' }, text: ['Menu'] },
  SectionBar: {
    props: { label: 'On this page', links: [{ href: '#a', label: 'A' }] },
    text: ['A'],
    label: ['On this page'],
  },
  SiteHeader: {
    text: [...HEADER_LINKS.map((link) => link.label), 'Join us'],
  },
  SiteFooter: {
    text: FOOTER_COLUMNS.flatMap((column) => [
      column.label,
      ...column.links.map((link) => link.label),
    ]),
  },
  OrganizationJsonLd: { text: ['"name":"MetaCensus"'] },
  Button: { props: { children: 'Save' }, text: ['Save'] },
  ButtonBadges: {
    props: {
      badges: ['user-signature', 'hash-chain'],
      compact: false,
      href: '/marks',
      linkLabel: 'About these marks',
    },
    text: ['User signature', 'Hash chain', 'About these marks'],
  },
  Card: {
    props: { title: 'Wave 3', level: 3, children: 'Detail' },
    text: ['Wave 3', 'Detail'],
  },
  Markdown: { props: { children: 'A **body**' }, text: ['A ', 'body'] },
  Prose: { props: { children: 'A body' }, text: ['A body'] },
  StatusChip: {
    props: { tone: 'caution', children: 'Look again' },
    text: ['Look again'],
  },
  Notice: {
    props: { title: 'Heads up', children: 'Read this' },
    text: ['Heads up', 'Read this'],
  },
  StatusLine: {
    props: { state: 'busy', children: 'Saving your answer' },
    text: ['Saving your answer'],
  },
  DescriptionList: {
    props: { items: [{ label: 'Size', value: 'Large' }] },
    text: ['Size', 'Large'],
  },
  PersonMark: {
    props: { name: 'Ada Lovelace' },
    text: ['AL'],
  },
  ProtectionMark: {
    props: { protections: ['user-signature', 'hash-chain'] },
    label: ['Protected: signed by its author, recorded in the hash chain'],
  },
  SignedRecordMark: {
    props: { record: { userSignature: { keyId: 'k' } }, readAs: 'x.Record' },
  },
  ProtectionVerifierProvider: {
    props: { verify: () => Promise.resolve([]), children: 'Inside' },
    text: ['Inside'],
  },
  Checklist: {
    props: {
      items: [
        { label: 'Write', done: true },
        { label: 'Ship', done: false },
      ],
    },
    text: ['Write', 'Done', 'Ship', 'Not done'],
  },
  EstimateHeadline: {
    props: { measure: 'RR', estimate: 2.58, low: 1.98, high: 3.36 },
    text: ['RR 2.58, interval 1.98 to 3.36', 'RR 2.58 (1.98–3.36)'],
  },
  Stepper: {
    props: { label: 'Progress', steps: ['Draft', 'Ship'], current: 1 },
    text: ['Draft', 'done', 'Ship', 'current'],
  },
  Meter: {
    props: { label: 'Votes', value: 5, max: 12, valueText: '5 of 12 votes' },
    text: ['Votes', '5 of 12 votes'],
  },
  TextDiff: {
    props: { before: 'counts.', after: 'counts by starting dose.' },
    text: ['counts', 'added: by starting dose'],
  },
  ListDiff: {
    props: { before: ['Age', 'Sex'], after: ['Sex', 'Dose'] },
    text: ['removed: Age', 'Sex', 'added: Dose'],
  },
  Attribution: {
    props: {
      steps: [
        {
          kind: 'made',
          actor: { kind: 'tool', name: 'extractor v3' },
          at: '2026-12-02T14:05:00Z',
          value: '42%',
        },
      ],
    },
    text: ['Made by extractor v3 (tool): 42%, 2 Dec 2026, 14:05 UTC'],
  },
  ActorMark: {
    props: { actor: { kind: 'person', name: 'A. Example' } },
    text: ['AE'],
  },
  ActorName: {
    props: { actor: { kind: 'tool', name: 'extractor v3' } },
    text: ['extractor v3 (tool)'],
  },
  When: {
    props: { at: '2026-12-02T14:05:00Z' },
    text: ['2 Dec 2026, 14:05 UTC'],
  },
  Timeline: {
    props: {
      label: 'History',
      events: [
        {
          id: 'a',
          at: '2026-12-02T14:05:00Z',
          actor: { kind: 'tool', name: 'extractor v3' },
          act: 'extracted',
          detail: 'Six values',
        },
      ],
    },
    text: [
      '2 Dec 2026',
      'extractor v3 (tool) extracted 14:05 UTC',
      'Six values',
    ],
    label: ['History'],
  },
  HistoryList: {
    props: {
      'aria-label': 'Comments',
      rows: [
        {
          id: 'a',
          at: '2026-12-02T14:05:00Z',
          actor: { kind: 'person', name: 'A. Example' },
          detail: 'Is 46% right?',
        },
      ],
    },
    text: ['2 Dec 2026', 'A. Example 14:05 UTC', 'Is 46% right?'],
    label: ['Comments'],
  },
  MatchBadge: {
    props: { resolution: 'page', page: 2 },
    text: ['Page 2 only'],
  },
  Excerpt: {
    props: { place: { id: 'p', source: 'a'.repeat(64), page: 2 } },
    text: ['Only page 2 was found, not the words', 'p. 2'],
  },
  NotFound: {
    props: { children: 'No such page' },
    text: ['Page not found', 'No such page', 'Go to the home page'],
  },
  LoadingState: { text: ['Loading'] },
  Skeleton: {},
  RefreshBar: {},
  EmptyState: {
    props: { title: 'Empty', children: 'Add one' },
    text: ['Empty', 'Add one'],
  },
  ErrorState: {
    props: { onRetry: () => {}, children: 'It failed' },
    text: ['It failed', 'Try again'],
  },
  Reveal: { props: { children: 'Shown' }, text: ['Shown'] },
  Stagger: {
    props: { as: 'ul', children: [h('li', { key: 1 }, 'One')] },
    text: ['One'],
  },
  Swap: {
    props: { value: 'copy', reserve: ['Copied'], children: 'Copy link' },
    text: ['Copy link'],
  },
  Odometer: { props: { value: 1234 }, text: ['1,234'] },
  PaperNames: { props: { papers: [], children: 'Named' }, text: ['Named'] },
  SteadyText: { props: { children: 'Week' }, text: ['Week'] },
  Field: {
    props: { error: 'Required', children: h(ui.Label, null, 'Name') },
    text: ['Name', 'Required'],
  },
  Label: { props: { children: 'Name' }, text: ['Name'] },
  Input: { props: { 'aria-label': 'Name' }, label: ['Name'] },
  Textarea: { props: { defaultValue: 'A note' }, text: ['A note'] },
  Select: {
    props: { children: [h('option', { key: 'a' }, 'Apples')] },
    text: ['Apples'],
  },
  Checkbox: { props: { label: 'Agree' }, text: ['Agree'] },
  Choice: {
    props: {
      label: 'Size',
      name: 'size',
      options: [
        { value: 's', label: 'Small' },
        { value: 'l', label: 'Large' },
      ],
    },
    text: ['Size', 'Small', 'Large'],
  },
  Fieldset: {
    props: { legend: 'Contact', hint: 'How we reach you', children: 'Body' },
    text: ['Contact', 'How we reach you', 'Body'],
  },
  Form: {
    props: { onSubmit: () => {}, children: h(ui.Label, null, 'Name') },
    text: ['Name'],
  },
  FormActions: {
    props: { action: h(ui.Button, { type: 'submit' }, 'Send') },
    text: ['Send'],
  },
  SubmitButton: {
    props: {
      pendingLabel: 'Sending',
      doneLabel: 'Sent',
      children: 'Send',
    },
    text: ['Send'],
  },
  Disclosure: {
    props: { label: 'More options', defaultOpen: true, children: 'Inside' },
    text: ['More options', 'Inside'],
  },
  ChoiceGroup: {
    props: {
      label: 'Size',
      children: (radio) => radio({ value: 's', label: 'Small' }, 0),
    },
    text: ['Size'],
  },
  FieldError: { props: { children: 'Required' }, text: ['Required'] },
  AudienceIcon: { props: { audience: 'engineers' }, label: ['Engineers'] },
  CodeGlyph: { props: { label: 'Code' }, label: ['Code'] },
  ResearchGlyph: { props: { label: 'Research' }, label: ['Research'] },
  RegulationGlyph: { props: { label: 'Regulation' }, label: ['Regulation'] },
  FundingGlyph: { props: { label: 'Funding' }, label: ['Funding'] },
  PartnershipGlyph: { props: { label: 'Partnership' }, label: ['Partnership'] },
  AlertIcon: { props: { label: 'Failed' }, label: ['Failed'] },
  ChainIcon: { props: { label: 'Chain' }, label: ['Chain'] },
  CheckIcon: { props: { label: 'Done' }, label: ['Done'] },
  ChevronLeftIcon: { props: { label: 'Back' }, label: ['Back'] },
  ChevronRightIcon: { props: { label: 'Forward' }, label: ['Forward'] },
  CloseIcon: { props: { label: 'Close' }, label: ['Close'] },
  InfoIcon: { props: { label: 'Note' }, label: ['Note'] },
  KeyIcon: { props: { label: 'Key' }, label: ['Key'] },
  KeysIcon: { props: { label: 'Keys' }, label: ['Keys'] },
  SealIcon: { props: { label: 'Seal' }, label: ['Seal'] },
  LockIcon: { props: { label: 'Locked' }, label: ['Locked'] },
  MinusIcon: { props: { label: 'Removed' }, label: ['Removed'] },
  PinIcon: { props: { label: 'Pinned' }, label: ['Pinned'] },
  PlusIcon: { props: { label: 'Added' }, label: ['Added'] },
  ProgressIcon: { props: { label: 'Working' }, label: ['Working'] },
  QuoteIcon: { props: { label: 'Quote' }, label: ['Quote'] },
  SlidersIcon: { props: { label: 'Settings' }, label: ['Settings'] },
  ToolIcon: { props: { label: 'Tool' }, label: ['Tool'] },
  FlavorChip: {
    props: { flavor: 'both' },
    label: ['Engineering and Quantitative science'],
  },
  ContributorFlavorKey: {
    text: ['Engineering', 'Quantitative science', 'Both'],
  },
  Axis: {
    props: {
      scale: ui.scaleLinear([0, 10], [0, 300]),
      side: 'bottom',
      label: 'Rate',
    },
    text: ['0', '10', 'Rate'],
  },
  PointMark: { props: { x: 0, y: 0 } },
  IntervalMark: { props: { x0: 0, x1: 10, y: 0 } },
  ReferenceLine: { props: { x: 5, label: 'No effect' }, text: ['No effect'] },
  Legend: {
    props: { items: [{ label: 'Trial A', series: 1, shape: 'circle' }] },
    text: ['Trial A'],
    label: ['Legend'],
  },
}

test('every static component renders its content with no JavaScript', async () => {
  const dist = dirname(
    createRequire(import.meta.url).resolve('@metacensus/library-ui'),
  )
  const components = {}
  const statics = readdirSync(dist, { recursive: true }).filter(
    (file) =>
      file.endsWith('.js') &&
      FAMILIES.some(({ id }) => file.startsWith(`${id}/`)) &&
      !file.split('/').includes('app'),
  )
  for (const file of statics) {
    const module = await import(pathToFileURL(join(dist, file)).href)
    for (const [name, value] of Object.entries(module)) {
      const renders = typeof value === 'function' || !!value?.$$typeof
      if (/^[A-Z](?![A-Z0-9_]*$)/.test(name) && renders)
        components[name] = value
    }
  }
  assert.deepEqual(
    Object.keys(components).filter((name) => !(name in STATIC)),
    [],
    'static components with no row',
  )
  for (const [name, { props, text: shown = [], label = [] }] of Object.entries(
    STATIC,
  )) {
    const html = renderToString(h(components[name], props))
    for (const script of html.match(/<script\b[^>]*>/g) ?? []) {
      assert.match(script, /type="application\/ld\+json"/, name)
    }
    for (const content of shown) {
      assert.ok(text(html).includes(content), `${name} shows ${content}`)
    }
    for (const content of label) {
      assert.ok(
        html.includes(`aria-label="${content}"`),
        `${name} is labelled ${content}`,
      )
    }
  }
})

test('SiteHeader and SiteFooter render with no script, the licence line inside the footer', () => {
  const header = renderToString(h(ui.SiteHeader))
  const footer = renderToString(h(ui.SiteFooter))
  assert.doesNotMatch(header + footer, /<script/)
  assert.match(header, /<nav aria-label="Primary"/)
  const inside = /<footer[^>]*>(.*)<\/footer>/s.exec(footer)[1]
  assert.ok(
    text(inside).includes(
      'Text licensed CC BY 4.0, except steward photos and the MetaCensus logo.',
    ),
  )
  assert.match(inside, /<a href="[^"]+" rel="license">CC BY 4.0<\/a>/)
})

test('SiteFooter renders EvidenceConsensus inside its home link, at rest and with no inline motion', () => {
  const footer = renderToString(h(ui.SiteFooter))
  const brand =
    /<div class="mc-footer-brand">(.*?)<p class="mc-footer-tagline"/s.exec(
      footer,
    )[1]
  assert.match(brand, /^<a href="\/"><span class="mc-evidence-consensus"/)
  const art = renderToString(h(ui.EvidenceConsensus))
  assert.doesNotMatch(art, /opacity|transform/)
  const lines = [...art.matchAll(/<line ([^>]*)>/g)].map((m) => m[1])
  assert.equal(lines.length, ui.BARS.length)
  lines.forEach((attributes, i) => {
    const { x1, y1, x2, y2 } = ui.barAt(i, 0)
    for (const [name, value] of Object.entries({ x1, y1, x2, y2 }))
      assert.match(attributes, new RegExp(`${name}="${value}"`))
  })
})

test('Footer and SiteFooter end with `line` when given, and render none without it', () => {
  const line = h('a', { href: '/l', rel: 'license' }, 'AGPL-3.0')
  const ends =
    /<p class="mc-footer-line"><a href="\/l" rel="license">AGPL-3.0<\/a><\/p><\/footer>$/
  assert.match(
    renderToString(h(ui.Footer, { line }, h('a', { href: '/c' }, 'C'))),
    ends,
  )
  assert.match(renderToString(h(ui.SiteFooter, { line })), ends)
  assert.doesNotMatch(renderToString(h(ui.Footer)), /mc-footer-line/)
  assert.doesNotMatch(renderToString(h(ui.SiteFooter)), /mc-footer-line/)
})

test('SiteHeader marks the link the current path falls under and drops Join us on its page', () => {
  const at = (currentPath) => renderToString(h(ui.SiteHeader, { currentPath }))
  assert.deepEqual(currentLinks(at('/blog/')), ['Blog'])
  assert.deepEqual(currentLinks(at('/')), ['Why'])
  assert.doesNotMatch(at('/partner/'), /Join us/)
  const none = at(undefined)
  assert.deepEqual(currentLinks(none), [])
  assert.match(none, /href="\/partner\/">Join us/)
})

test('with an origin, SiteHeader and SiteFooter link every root-relative href on it', () => {
  const origin = 'https://www.metacensus.org'
  const html = renderToString(
    h('div', null, h(ui.SiteHeader, { origin }), h(ui.SiteFooter, { origin })),
  )
  const all = hrefs(html)
  for (const href of all) assert.match(href, /^https:\/\//, href)
  assert.ok(all.includes(`${origin}/`))
  assert.ok(all.includes(`${origin}/partner/?interest=early-access`))
  assert.ok(all.includes('https://research.metacensus.org/'))
  assert.ok(all.includes('https://github.com/metacensus'))
})

test("SiteHeader's actions replace Join us, and null leaves none", () => {
  const given = renderToString(
    h(ui.SiteHeader, { actions: h(ui.Button, null, 'Log in') }),
  )
  assert.match(given, /<div class="mc-header-actions"><button[^>]*>Log in/)
  assert.doesNotMatch(given, /Join us/)
  assert.doesNotMatch(
    renderToString(h(ui.SiteHeader, { actions: null })),
    /mc-header-actions/,
  )
})

test('OrganizationJsonLd renders the JSON-LD as one script', async () => {
  const { organizationJsonLdScript } =
    await import('@metacensus/library-ui/organization')
  assert.equal(
    renderToString(h(ui.OrganizationJsonLd)),
    `<script type="application/ld+json">${organizationJsonLdScript()}</script>`,
  )
})

test('a Dialog renders closed on the server, named by its title or label', () => {
  const titled = renderToString(
    h(ui.Dialog, { open: true, onClose() {}, title: 'Note' }, 'Body'),
  )
  const id = /<h2 id="([^"]+)"/.exec(titled)?.[1]
  assert.ok(id)
  assert.ok(titled.includes(`aria-labelledby="${id}"`))
  assert.doesNotMatch(titled, /<dialog[^>]* open/)
  assert.match(
    renderToString(
      h(ui.Dialog, { open: false, onClose() {}, label: 'Source' }),
    ),
    /<dialog[^>]*aria-label="Source"/,
  )
})

test('a busy Dialog is aria-busy with its close control aria-disabled, and neither shows otherwise', () => {
  const busy = renderToString(
    h(ui.Dialog, { open: false, onClose() {}, title: 'Note', busy: true }),
  )
  assert.match(busy, /<dialog[^>]* aria-busy="true"/)
  assert.match(busy, /<button[^>]* aria-disabled="true"/)
  const idle = renderToString(
    h(ui.Dialog, { open: false, onClose() {}, title: 'Note' }),
  )
  assert.doesNotMatch(idle, /aria-busy|aria-disabled/)
})

test('a Dialog puts no attribute of its own for backdropClose or busy on the dialog', () => {
  const html = renderToString(
    h(ui.Dialog, {
      open: false,
      onClose() {},
      title: 'Note',
      backdropClose: false,
      busy: false,
    }),
  )
  assert.doesNotMatch(html, /backdrop|busy/i)
})

test('a ConfirmDialog renders closed on the server as an alertdialog named by its title and described by its body, with no close control', () => {
  const html = renderToString(
    h(
      ui.ConfirmDialog,
      {
        open: true,
        title: 'Send to QC?',
        confirmLabel: 'Send',
        onConfirm() {},
        onClose() {},
      },
      'It cannot be recalled.',
    ),
  )
  const name = /aria-labelledby="([^"]+)"/.exec(html)?.[1]
  const body = /aria-describedby="([^"]+)"/.exec(html)?.[1]
  assert.match(html, /<dialog[^>]*role="alertdialog"/)
  assert.ok(name && html.includes(`<h2 id="${name}"`))
  assert.ok(body && html.includes(`<div id="${body}">It cannot be recalled.`))
  assert.doesNotMatch(html, /<dialog[^>]* open/)
  assert.doesNotMatch(html, />Close</)
  // The confirm submits the dialog's form, first; Cancel follows it.
  const buttons = [...html.matchAll(/<button([^>]*)>/g)].map((m) => m[1])
  assert.equal(buttons.length, 2)
  assert.match(buttons[0], /type="submit"/)
  assert.match(html, /<form[^>]*>.*Send.*>Cancel</s)
})

test('the nav disclosure is a checkbox its label controls', () => {
  const html = renderToString(nav)
  const id = /<input id="([^"]+)" type="checkbox"/.exec(html)?.[1]
  assert.ok(id)
  assert.ok(html.includes(`for="${id}"`))
})

const shell = (rail = {}, section = {}) =>
  renderToString(
    h(
      ui.SectionShell,
      {
        rail: h(ui.Rail, {
          sections: [
            { href: '/people/', label: 'People', current: true },
            { href: '/studies/', label: 'Studies' },
          ],
          footer: h('button', null, 'Theme'),
          ...rail,
        }),
        label: 'People',
        links: [
          { href: '/people/', label: 'Directory' },
          { href: '/people/invites/', label: 'Invites', current: true },
        ],
        ...section,
      },
      h('h1', null, 'Invites'),
    ),
  )

test('SectionShell renders the rail, the section nav, then one main, with no script', () => {
  const html = shell()
  assert.doesNotMatch(html, /<script/)
  assert.match(
    html,
    /<nav[^>]*aria-label="Sections".*aria-current="page"[^>]*>(?:<span[^>]*>)*People<.*class="mc-rail-footer"><button>Theme<\/button>.*<\/nav><div class="mc-section"><nav[^>]*aria-label="People".*<main[^>]*><h1>Invites<\/h1><\/main>/s,
  )
  assert.equal(html.match(/aria-current="page"/g).length, 2)
  assert.deepEqual(currentLinks(html), ['People', 'Invites'])
  assert.equal(html.match(/<main/g).length, 1)
})

test("link-mode Tabs renders SectionShell's links bar, the current link marked, with no script", () => {
  const tabs = renderToString(
    h(ui.Tabs, {
      label: 'People',
      links: [
        { href: '/people/', label: 'Directory' },
        { href: '/people/invites/', label: 'Invites', current: true },
      ],
    }),
  )
  assert.doesNotMatch(tabs, /<script/)
  assert.match(tabs, /^<nav aria-label="People" class="mc-tab-links">/)
  assert.deepEqual(currentLinks(tabs), ['Invites'])
  assert.equal(
    /<nav aria-label="People".*?<\/nav>/s.exec(shell())[0],
    tabs
      .replace(
        '"mc-tab-links"',
        '"mc-tab-links mc-tab-links-secondary mc-section-links"',
      )
      .replace(/react-aria-[^"]+/, /react-aria-[^"]+/.exec(shell())[0]),
  )
})

test('panel-mode Tabs renders a named tablist and one tabpanel labelled by its tab, every panel mounted', () => {
  const html = renderToString(
    h(ui.Tabs, {
      label: 'Views',
      defaultValue: 'b',
      panels: [
        { value: 'a', label: 'Alpha', panel: 'The first view' },
        { value: 'b', label: 'Beta', panel: 'The second view' },
      ],
    }),
  )
  assert.match(html, /<div[^>]*aria-label="Views"[^>]*role="tablist"/)
  assert.equal(html.match(/role="tabpanel"/g).length, 1)
  const by = /aria-labelledby="([^"]+)"[^>]*role="tabpanel"/.exec(html)[1]
  assert.match(
    html,
    new RegExp(`id="${by}"[^>]*aria-selected="true"[^>]*>(<[^>]+>)?Beta<`),
  )
  for (const view of ['The first view', 'The second view'])
    assert.ok(text(html).includes(view), view)
})

test('PageHeader renders one heading, its ancestors as links and only the slots given', () => {
  const bare = renderToString(h(ui.PageHeader, { title: 'Task 4' }))
  assert.match(bare, /<h1 class="mc-type-display">Task 4<\/h1>/)
  assert.doesNotMatch(bare, /<nav|<p|mc-page-header-actions|<script/)

  const html = renderToString(
    h(ui.PageHeader, {
      title: 'Task 4',
      level: 2,
      breadcrumb: [
        { href: '/', label: 'Home' },
        { href: '/t', label: 'Tasks' },
      ],
      breadcrumbLabel: 'You are here',
    }),
  )
  assert.match(html, /<nav aria-label="You are here"/)
  assert.deepEqual(
    [...html.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) =>
      m.slice(1),
    ),
    [
      ['/', 'Home'],
      ['/t', 'Tasks'],
    ],
  )
  assert.equal(html.match(/<h[1-6]/g).length, 1)
  assert.match(html, /<h2 class="mc-type-display">Task 4<\/h2>/)
  assert.equal(text(html).split('Task 4').length, 2)
  assert.doesNotMatch(
    renderToString(h(ui.PageHeader, { title: 'T', breadcrumb: [] })),
    /<nav/,
  )
})

test("the rail's disclosure is a checkbox its label controls", () => {
  const html = shell()
  const id = /<input id="([^"]+)" type="checkbox"/.exec(html)?.[1]
  assert.ok(id)
  assert.ok(html.includes(`for="${id}"`))
})

test('with no links SectionShell renders no section nav, and with no footer the rail none', () => {
  const html = shell({ footer: undefined }, { links: undefined })
  assert.equal(html.match(/<nav/g).length, 1)
  assert.doesNotMatch(html, /mc-rail-footer/)
  assert.equal(shell({}, { links: [] }).match(/<nav/g).length, 1)
})

test('inside a Field a Label keeps the id that names its control, whatever id it is given; outside one, its own', () => {
  const inField = renderToString(
    h(ui.Field, null, h(ui.Label, { id: 'mine' }, 'Name'), h(ui.Input)),
  )
  const field = /<input[^>]*id="([^"]+)"/.exec(inField)[1]
  assert.match(inField, new RegExp(`<label[^>]*id="${field}-label"`))
  assert.match(
    renderToString(h(ui.Label, { id: 'mine' }, 'Name')),
    /<label[^>]*id="mine"/,
  )
})

test('the tools render on the server', () => {
  const html = renderToString(
    h(
      'form',
      null,
      h(
        ui.Field,
        { error: 'Required' },
        h(ui.Label, null, 'Name'),
        h(ui.Input),
      ),
      h(ui.Textarea),
      h(ui.Select, null, h('option', null, 'One')),
      h(ui.Checkbox, { label: 'Agree' }),
      h(ui.Choice, {
        label: 'Pick',
        name: 'pick',
        options: [{ value: 'a', label: 'A' }],
        defaultValue: 'a',
      }),
      h(ui.Notice, { title: 'Heads up' }, 'Body'),
      h(ui.Chip, { family: 'blue' }, 'Chip'),
      h(ui.Button, { variant: 'secondary' }, 'Save'),
      h(ui.Button, { danger: true }, 'Delete'),
      h(ui.Button, { variant: 'inverse' }, 'Join'),
      h(ui.CreateButton, { label: 'New person', href: '/new' }),
      h(ui.DisplayControls),
    ),
  )
  for (const c of [
    'mc-field',
    'mc-control',
    'mc-choice',
    'mc-choice-input',
    'mc-choice-list',
    'mc-notice',
    'mc-chip-blue',
    'mc-button-secondary',
    'mc-button-danger',
    'mc-button-inverse',
    'mc-create-button-label',
    'mc-display',
  ])
    assert.ok(html.includes(c), c)
})

test('PdfPage renders a busy frame on the server, whole or cropped', async () => {
  const { PdfPage } = await import('@metacensus/library-ui/pdf')
  const source = { url: '/paper.pdf', sha256: '0'.repeat(64) }
  const whole = renderToString(h(PdfPage, { source, page: 3 }))
  assert.match(whole, /aria-busy="true"/)
  assert.match(whole, /role="group" aria-label="Page 3"/)
  const crop = {
    '@context': 'http://www.w3.org/ns/anno.jsonld',
    type: 'Annotation',
    target: {
      source: { sha256: '0'.repeat(64) },
      selector: [
        {
          type: 'PdfQuadSelector',
          quads: [{ page: 3, points: [0, 0, 1, 0, 1, 1, 0, 1] }],
        },
      ],
    },
  }
  const cropped = renderToString(
    h(PdfPage, { source, page: 3, crop, label: 'the passage' }),
  )
  assert.match(cropped, /aria-busy="true"/)
  assert.match(cropped, /role="img" aria-label="the passage"/)
  assert.match(cropped, /aria-expanded="false"/)
})

test('a StatusLine renders both regions with no script: idle, busy and done in the status, failed in the alert with its fix after', () => {
  /** What sits in each region, and after them. */
  const parts = (html) => {
    const status = html.indexOf('<span role="status">')
    const alert = html.indexOf('<span role="alert">')
    const after = html.indexOf('</span></span>', alert)
    return {
      status: html.slice(status, alert),
      alert: html.slice(alert, after),
      after: html.slice(after),
    }
  }
  for (const state of ['idle', 'busy', 'done']) {
    const html = renderToString(
      h(ui.StatusLine, { state, fix: h('button', null, 'Retry') }, 'Words'),
    )
    assert.match(parts(html).status, /Words/, state)
    assert.match(html, /<span role="alert"><\/span>/, state)
    assert.doesNotMatch(html, /Retry/, state)
  }
  const html = renderToString(
    h(
      ui.StatusLine,
      { state: 'failed', fix: h('button', null, 'Retry') },
      'Words',
    ),
  )
  assert.match(html, /<span role="status"><\/span>/)
  assert.match(parts(html).alert, /Words/)
  assert.doesNotMatch(parts(html).alert, /Retry/)
  assert.match(parts(html).after, /Retry/)
})

test('a Notice takes a tone, info by default, as its class, and tone stays off the DOM', () => {
  for (const tone of ['info', 'positive', 'caution', 'problem']) {
    const html = renderToString(h(ui.Notice, { tone }, 'Body'))
    assert.ok(html.includes(`mc-notice mc-notice-${tone}`), tone)
    assert.ok(!html.includes('tone='), tone)
  }
  const plain = renderToString(h(ui.Notice, null, 'Body'))
  assert.ok(plain.includes('mc-notice mc-notice-info'))
})

test("a Notice leads with its tone's glyph, hidden from assistive technology, then its title, body and action row", () => {
  const glyph = (tone) =>
    renderToStaticMarkup(h(ui.Notice, { tone }, 'Body')).match(
      /^<div [^>]*><span class="mc-notice-glyph">(<svg[^>]*>.*?<\/svg>)<\/span><div class="mc-notice-body mc-type-body">Body<\/div><\/div>$/,
    )?.[1]
  for (const [tone, Icon] of [
    ['info', ui.InfoIcon],
    ['positive', ui.CheckIcon],
    ['caution', ui.AlertIcon],
  ]) {
    assert.equal(glyph(tone), renderToStaticMarkup(h(Icon)), tone)
    assert.match(glyph(tone), /aria-hidden="true"/, tone)
  }
  assert.match(glyph('problem'), /aria-hidden="true"/)
  assert.notEqual(glyph('problem'), glyph('caution'))
  const full = renderToStaticMarkup(
    h(
      ui.Notice,
      {
        title: 'Title',
        action: h('button', null, 'Act'),
        onDismiss() {},
        dismissLabel: 'Hide',
      },
      'Body',
    ),
  )
  assert.match(
    full,
    /mc-notice-title[^>]*>Title<.*mc-notice-body[^>]*>Body<.*mc-notice-actions"><button>Act<.*aria-label="Hide"/s,
  )
})

test('a Reveal renders shown: its element and mc-reveal alone, with no script', () => {
  const html = renderToString(h(ui.Reveal, { as: 'section' }, 'Body'))
  assert.equal(html, '<section class="mc-reveal">Body</section>')
})

test('a Stagger renders its element and children plainly; on view it renders shown', () => {
  const list = (on) =>
    renderToString(
      h(ui.Stagger, { as: 'ol', on }, h('li', null, 'A'), h('li', null, 'B')),
    )
  assert.equal(list(), '<ol class="mc-stagger"><li>A</li><li>B</li></ol>')
  assert.equal(
    list('view'),
    '<ol class="mc-stagger" data-arrival="shown"><li>A</li><li>B</li></ol>',
  )
})

test('a Swap renders its content first, then each reserve hidden, with nothing leaving', () => {
  assert.equal(
    renderToString(
      h(ui.Swap, { value: 0, effect: 'blur', reserve: ['Copied'] }, 'Copy'),
    ),
    '<span class="mc-swap mc-swap-blur"><span>Copy</span><span class="mc-swap-reserve" aria-hidden="true">Copied</span></span>',
  )
})

test('an Odometer is read as its formatted number once, and draws a cell per character', () => {
  const html = renderToString(
    h(ui.Odometer, { value: 0.125, format: { style: 'percent' } }),
  )
  assert.match(
    html,
    /^<span class="mc-odometer mc-numeric"><span class="mc-visually-hidden">13%<\/span><span class="mc-odometer-row" aria-hidden="true">/,
  )
  assert.equal(text(html), '13%13%')
  assert.equal(html.match(/class="mc-swap mc-swap-up"/g).length, 2)
  assert.equal(html.match(/class="mc-swap mc-swap-fade"/g).length, 1)
})

test('a PersonMark names itself, draws first-and-last initials and lays a photo over them', () => {
  const mark = (props) =>
    renderToString(h(ui.PersonMark, { name: 'Ada B. Lovelace', ...props }))
  assert.match(mark(), /role="img" aria-label="Ada B. Lovelace"/)
  assert.match(mark(), /data-size="default"[^>]*>AL<\/span>/)
  assert.match(mark({ name: 'Plato' }), />P<\/span>/)
  assert.match(mark({ name: 'J.R.R. Tolkien' }), />JT<\/span>/)
  assert.match(mark({ size: 'compact' }), /data-size="compact"/)
  assert.match(mark({ 'aria-hidden': true }), /aria-hidden="true"/)
  assert.match(
    mark({ image: '/ada.webp' }),
    />AL<img class="mc-person-mark-photo" src="\/ada.webp" alt="" loading="lazy"\/><\/span>/,
  )
  assert.doesNotMatch(mark({ image: '/ada.webp' }), / style=|preload/)
  assert.doesNotMatch(mark(), /mc-person-mark-photo/)
})

test('an organization seal is a tied scroll with a hanging rosette, named in a ProtectionMark and a Button', () => {
  const seal = renderToString(h(ui.SealIcon))
  assert.match(seal, /class="mc-seal-glyph"/)
  const glyph = (html) => html.split('class="mc-seal-glyph"').length - 1
  const mark = renderToString(
    h(ui.ProtectionMark, { protections: ['org-seal'] }),
  )
  assert.equal(glyph(mark), 1)
  assert.match(
    mark,
    /aria-label="Protected: sealed by the organization when the run finished"/,
  )
  assert.match(
    renderToString(
      h(ui.ProtectionMark, { protections: ['org-seal'], upload: true }),
    ),
    /aria-label="Protected: sealed by the organization when uploaded"/,
  )
  assert.match(
    renderToString(
      h(ui.ProtectionMark, { protections: ['org-seal', 'org-seal'] }),
    ),
    /aria-label="Protected: 2 organization seals"/,
  )
  const button = renderToString(h(ui.Button, { badges: ['org-seal'] }, 'Run'))
  assert.match(button, /Org seal/)
  assert.match(button, /An organization seals it/)
  assert.equal(glyph(button), 2, 'one in the strip and one in the panel')
})

test('a ProtectionMark draws a lock and a badge per protection and a chain per place in the chain, named in the past tense, and nothing for none', () => {
  const mark = (protections, props) =>
    renderToString(h(ui.ProtectionMark, { protections, ...props }))
  const count = (html, start) => html.split(start).length - 1
  const glyphs = (html) => ({
    locks: count(html, 'M7.3 11.53'),
    keys: count(html, 'ZM10.902 10.902L'),
    orgs: count(html, 'translate(12 12) scale(0.85)'),
    chains: count(html, 'M3.87 14.03'),
  })
  const name = (html) => /aria-label="([^"]*)"/.exec(html)?.[1]
  assert.equal(mark([]), '')
  const one = mark(['user-signature'])
  assert.match(
    one,
    /^<span role="img" aria-label="Protected: signed by its author" class="mc-protection-mark">/,
  )
  assert.deepEqual(glyphs(one), { locks: 1, keys: 1, orgs: 0, chains: 0 })
  const all = mark(['user-signature', 'org-signature', 'hash-chain'])
  assert.equal(
    name(all),
    'Protected: signed by its author, signed by an organization, recorded in the hash chain',
  )
  assert.deepEqual(glyphs(all), { locks: 1, keys: 1, orgs: 1, chains: 1 })
  // A repeated kind is counted, never attributed: it may be several people.
  const repeats = mark([
    'user-signature',
    'user-signature',
    'org-signature',
    'org-signature',
    'org-signature',
    'hash-chain',
    'hash-chain',
  ])
  assert.equal(
    name(repeats),
    'Protected: 2 user signatures, 3 organization signatures, recorded twice in the hash chain',
  )
  assert.deepEqual(glyphs(repeats), { locks: 1, keys: 2, orgs: 3, chains: 2 })
  assert.equal(count(repeats, 'aria-hidden="true"'), 8)
  assert.deepEqual(
    glyphs(mark(['hash-chain', 'user-signature', 'hash-chain'])),
    {
      locks: 1,
      keys: 1,
      orgs: 0,
      chains: 2,
    },
  )
  assert.equal(
    name(mark(['hash-chain', 'hash-chain', 'hash-chain'])),
    'Protected: recorded 3 times in the hash chain',
  )
  // The signer replaces "its author" for the one user signature, and the rest
  // is still generated from the protections.
  assert.equal(
    name(
      mark(['user-signature', 'org-signature', 'hash-chain'], {
        signer: 'Ada Lovelace',
      }),
    ),
    'Protected: signed by Ada Lovelace, signed by an organization, recorded in the hash chain',
  )
  assert.equal(
    name(
      mark(['user-signature', 'user-signature'], { signer: 'Ada Lovelace' }),
    ),
    'Protected: 2 user signatures',
  )
  assert.equal(
    name(mark(['org-signature'], { signer: 'Ada Lovelace' })),
    'Protected: signed by an organization',
  )
  assert.doesNotMatch(all, /<script|<button| style=|tabindex/)
  assert.equal(count(all, 'aria-hidden="true"'), 4)
})

test('a record claims a signature for each of its signature fields, a seal or a countersignature, and none once removed', async () => {
  const { claimsOf } = await import(
    pathToFileURL(
      join(
        dirname(
          createRequire(import.meta.url).resolve('@metacensus/library-ui'),
        ),
        'records/SignedRecordMark.js',
      ),
    ).href
  )
  const key = { keyId: 'k' }
  for (const [form, record, claims] of [
    ['unsigned', { content: {} }, []],
    ['signed', { userSignature: key }, ['user-signature']],
    [
      'countersigned',
      { userSignature: key, institutionalSignature: key },
      ['user-signature', 'org-signature'],
    ],
    ['sealed', { seal: { institutionalSignature: key } }, ['org-seal']],
    ['a seal with nothing in it', { seal: {} }, []],
    ['removed', { userSignature: key, removal: {} }, []],
    ['undefined signatures', { userSignature: undefined }, []],
  ]) {
    assert.deepEqual(claimsOf(record), claims, form)
  }
})

test('a SignedRecordMark draws nothing on the server, where no check has run', () => {
  const record = { userSignature: { keyId: 'k' } }
  const verify = () => Promise.resolve(['user-signature'])
  assert.equal(
    renderToString(h(ui.SignedRecordMark, { record, readAs: 'x.Record' })),
    '',
  )
  assert.equal(
    renderToString(
      h(
        ui.ProtectionVerifierProvider,
        { verify },
        h(ui.SignedRecordMark, { record, readAs: 'x.Record' }),
      ),
    ),
    '',
  )
})

test('a DescriptionList renders div groups, a node value as given and an empty value as a dash heard as Not given', () => {
  const html = renderToString(
    h(ui.DescriptionList, {
      className: 'extra',
      items: [
        { label: 'Title', value: 'A record' },
        { label: 'Steward', value: h('a', { href: '/ada' }, 'Ada') },
        { label: 'Funding', value: null },
        { label: 'Source', value: '' },
        { label: 'Issues', value: 0 },
      ],
    }),
  )
  assert.ok(
    html.startsWith(
      '<dl class="mc-dl mc-dl-grid extra"><div><dt>Title</dt><dd>A record</dd></div>',
    ),
  )
  assert.ok(html.includes('<dd><a href="/ada">Ada</a></dd>'))
  const dash =
    '<dd class="mc-dl-empty"><span aria-hidden="true">—</span><span class="mc-visually-hidden">Not given</span></dd>'
  assert.ok(html.includes(`<dt>Funding</dt>${dash}`))
  assert.ok(html.includes(`<dt>Source</dt>${dash}`))
  assert.ok(html.includes('<dt>Issues</dt><dd>0</dd>'))
})

test('a Card is plain, a link its title carries, or a native details whose summary holds the heading', () => {
  const card = (props) =>
    renderToString(
      h(ui.Card, { title: 'T', level: 3, ...props }, h('p', null, 'B')),
    )
  assert.equal(
    card({
      className: 'extra',
      as: 'section',
      meta: 'M',
      action: 'A',
      secondaryActions: 'S',
      actionStatus: 'W',
      destructiveAction: 'D',
    }),
    '<section class="mc-card extra"><div class="mc-card-box"><div class="mc-card-head"><h3 class="mc-card-title mc-type-subheading">T</h3><span class="mc-card-meta">M</span></div><div class="mc-card-body"><p>B</p></div><div class="mc-card-actions"><span class="mc-card-destructive">D</span>S<!-- -->W<!-- -->A</div></div></section>',
  )
  assert.match(
    card({ href: '/t', current: true, linkProps: { rel: 'next' } }),
    /^<article class="mc-card"><div class="mc-card-box mc-card-linked mc-card-current"><div class="mc-card-head"><h3 class="mc-card-title mc-type-subheading"><a rel="next" href="\/t" class="mc-card-link" aria-current="page">T<svg [^>]*class="mc-icon mc-card-arrow"[^>]*>.*?<\/svg><\/a><\/h3>/,
  )
  assert.doesNotMatch(card({ href: '/t' }), /aria-current/)
  const folded = card({
    collapsible: true,
    name: 'g',
    foldedSummary: 'F',
    level: 4,
  })
  assert.match(
    folded,
    /^<article class="mc-card"><details class="mc-card-box mc-card-fold" name="g"><summary class="mc-card-head"><h4 class="mc-card-title mc-type-subheading">T<\/h4><span class="mc-card-folded">F<\/span><svg [^>]*aria-hidden="true"[^>]*class="mc-icon mc-card-marker"[^>]*>.*<\/summary><div class="mc-card-content"><div class="mc-card-body"><p>B<\/p><\/div><\/div><\/details><\/article>$/,
  )
  assert.doesNotMatch(folded, /role=|aria-expanded|<script| open=""/)
  assert.match(
    card({ collapsible: true, defaultOpen: true }),
    /^<article class="mc-card"><details(?=[^>]* open="")[^>]*>/,
  )
})

test('a Checklist says each state in hidden words when read-only, and is native checkboxes with onToggle', () => {
  const items = [
    { label: 'Draft', done: true },
    { label: 'Field', done: false },
  ]
  const list = (props) =>
    renderToString(h(ui.Checklist, { items, ...props })).replaceAll(
      '<!-- -->',
      '',
    )
  const read = list({ className: 'extra' })
  assert.ok(read.startsWith('<div class="mc-checklist-box extra">'))
  assert.match(
    read,
    /<div role="meter" aria-label="Progress" aria-valuenow="1"[^>]* aria-valuetext="1 of 2 done"/,
  )
  assert.ok(
    read.endsWith(
      '<ul role="list" class="mc-checklist"><li class="mc-checklist-item mc-checklist-done"><span class="mc-checklist-status">Done: </span><span class="mc-checklist-label">Draft</span></li><li class="mc-checklist-item"><span class="mc-checklist-status">Not done: </span><span class="mc-checklist-label">Field</span></li></ul></div>',
    ),
  )
  assert.match(
    list({ doneLabel: 'Fait', notDoneLabel: 'À faire' }),
    /Fait: <\/span><span class="mc-checklist-label">Draft<\/span>.*À faire: <\/span><span class="mc-checklist-label">Field/,
  )
  const togglable = list({ onToggle: () => {} })
  const boxes = togglable.match(/<input[^>]*>/g) ?? []
  assert.equal(boxes.length, 2)
  assert.ok(boxes.every((box) => box.includes('type="checkbox"')))
  assert.ok(boxes[0].includes('checked=""'))
  assert.ok(!boxes[1].includes('checked'))
  assert.ok(
    togglable.includes(
      '<span><span class="mc-checklist-label">Draft</span></span></label>',
    ),
  )
  assert.doesNotMatch(togglable, /mc-checklist-status|<script/)
})

test('an Axis given ticks and format labels them, reading neither from its scale', () => {
  const unread = () => {
    throw new Error('read the scale default')
  }
  const scale = Object.assign((value) => value * 100, {
    domain: [0.8, 1.25],
    range: [80, 125],
    ticks: unread,
    format: unread,
    invert: unread,
  })
  const labels = (html) =>
    [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1])
  assert.deepEqual(
    labels(
      renderToString(
        h(ui.Axis, {
          scale,
          side: 'left',
          ticks: [0.8, 1, 1.25],
          format: (value) => `${value}×`,
        }),
      ),
    ),
    ['0.8×', '1×', '1.25×'],
  )
  const years = ui.scaleTime(
    [new Date('1990-01-01'), new Date('2000-01-01')],
    [0, 300],
  )
  assert.deepEqual(
    labels(
      renderToString(
        h(ui.Axis, {
          scale: years,
          side: 'bottom',
          format: (date) => String(date.getUTCFullYear()),
        }),
      ),
    ),
    ['1990', '1992', '1994', '1996', '1998', '2000'],
  )
})

test('TextDiff and ListDiff mark with del and ins, each opening with its words, and show one version alone', () => {
  const html = (Diff, props) =>
    renderToString(h(Diff, props)).replaceAll('<!-- -->', '')
  const counts = { before: 'counts.', after: 'counts by starting dose.' }
  assert.equal(
    html(ui.TextDiff, { ...counts, className: 'extra' }),
    '<span class="extra">counts <ins class="mc-diff-added"><span class="mc-diff-said">added: </span>by starting dose</ins>.</span>',
  )
  const swap = { before: 'Supports it.', after: 'Qualifies it.' }
  assert.match(
    html(ui.TextDiff, {
      ...swap,
      words: { removed: 'only in A', added: 'only in B' },
    }),
    /<del [^>]*><span class="mc-diff-said">only in A: <\/span>Supports<\/del><ins [^>]*><span class="mc-diff-said">only in B: <\/span>Qualifies<\/ins> it\./,
  )
  assert.equal(
    html(ui.TextDiff, { before: 'a  b\nc', after: 'a b c' }),
    '<span>a b c</span>',
  )
  assert.equal(
    html(ui.TextDiff, { before: 'a  b', after: 'a b', show: 'before' }),
    '<span>a  b</span>',
  )
  const list = {
    before: [
      'Age',
      { key: 'sex', label: h('a', { href: '/sex' }, 'Sex') },
      'Dose',
    ],
    after: ['Dose', { key: 'sex', label: 'Sex' }, 'Weight'],
  }
  const items = html(ui.ListDiff, list)
  assert.match(items, /^<ul role="list" class="mc-list-diff">/)
  assert.deepEqual(
    [...items.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(([, item]) => text(item)),
    ['removed: Age', 'Dose', 'Sex', 'added: Weight'],
  )
  assert.equal(
    html(ui.ListDiff, { before: ['A', 'B'], after: ['A', 'A'] }).match(/<del /g)
      ?.length,
    1,
    'a removal shows once though the item before it repeats',
  )
  assert.match(
    items,
    /<li class="mc-list-diff-marked"><svg[^>]*aria-hidden="true"[^>]*><path d="M5 12h14"><\/path><\/svg><del class="mc-diff-removed"><span class="mc-diff-said">removed: <\/span>Age<\/del><\/li>/,
  )
  for (const [Diff, props] of [
    [ui.TextDiff, swap],
    [ui.ListDiff, list],
  ]) {
    const before = html(Diff, { ...props, show: 'before' })
    const after = html(Diff, { ...props, show: 'after' })
    assert.match(before, /<del /)
    assert.doesNotMatch(before, /<ins /)
    assert.match(after, /<ins /)
    assert.doesNotMatch(after, /<del /)
  }
  assert.match(
    html(ui.ListDiff, { ...list, show: 'before' }),
    /<a href="\/sex">Sex<\/a>/,
  )
})

const tool = { kind: 'tool', name: 'extractor v3' }
const person = { kind: 'person', name: 'A. Example' }

/** Each flag StatusChip in an Attribution's markup, as `tone: words`. */
const flagsIn = (html) =>
  [
    ...html.matchAll(
      /<span class="mc-status-chip mc-status-chip-(\w+)">.*?<\/svg>(.*?)<\/span>/g,
    ),
  ].map(([, tone, words]) => `${tone}: ${words.replaceAll('&#x27;', "'")}`)

test('an Attribution lists its steps in time order, each with its verb, value, actor, time and flag', () => {
  const html = renderToString(
    h(ui.Attribution, {
      steps: [
        {
          kind: 'checked',
          actor: { kind: 'person', name: 'B. Sample' },
          at: '2026-12-03T09:30:00Z',
          value: '46%',
        },
        {
          kind: 'made',
          actor: tool,
          at: '2026-12-01T08:00:00Z',
          verb: 'Extracted',
          value: '42%',
        },
        { kind: 'changed', actor: person, at: new Date('2026-12-02T14:05Z') },
      ],
      className: 'extra',
    }),
  )
  assert.match(
    html,
    /^<div class="mc-attribution extra"><ol role="list" class="mc-attribution-steps" aria-label="Where this value came from">/,
  )
  const steps = /<ol[^>]*>(.*?)<\/ol>/.exec(html)[1]
  assert.deepEqual(
    [
      ...steps.matchAll(
        /<li class="mc-actor-said" data-kind="(\w+)">(.*?)<\/li>/g,
      ),
    ].map(([, kind, step]) => [
      kind,
      /<span [^>]*class="mc-(?:actor|person)-mark"[^>]*aria-hidden="true">/.test(
        step,
      ),
      text(
        step.replace(
          /<span (?:class="mc-actor-mark"|role="img").*?<\/span>/,
          '',
        ),
      ),
    ]),
    [
      [
        'tool',
        true,
        'Extracted by extractor v3 (tool): 42%, 1 Dec 2026, 08:00 UTC',
      ],
      [
        'person',
        true,
        'Changed by A. Example, 2 Dec 2026, 14:05 UTC A person changed a tool&#x27;s value',
      ],
      ['person', true, 'Checked by B. Sample: 46%, 3 Dec 2026, 09:30 UTC'],
    ],
  )
  assert.deepEqual(
    [...steps.matchAll(/<time class="mc-when" datetime="([^"]+)"/gi)].map(
      ([, at]) => at,
    ),
    [
      '2026-12-01T08:00:00.000Z',
      '2026-12-02T14:05:00.000Z',
      '2026-12-03T09:30:00.000Z',
    ],
  )
  assert.match(steps, /<svg[^>]*aria-hidden="true"/)
  assert.doesNotMatch(html, /<script/)
  const tied = (verbs) =>
    text(
      renderToString(
        h(ui.Attribution, {
          steps: verbs.map((verb) => ({
            kind: 'made',
            actor: tool,
            at: '2026-12-01T08:00:00Z',
            verb,
          })),
        }),
      ),
    )
  assert.match(tied(['First', 'Second']), /First.*Second/)
  assert.match(tied(['Second', 'First']), /Second.*First/)
})

/** Each step's flags in an Attribution's markup, joined by spaces. */
const flagsBy = (html) =>
  [...html.matchAll(/<li class="mc-actor-said"[^>]*>(.*?)<\/li>/g)].map(
    ([, step]) => flagsIn(step).join(' '),
  )

const FLAGS = {
  changed: "neutral: A person changed a tool's value",
  replaced: "caution: A tool replaced a person's value",
  stale: 'caution: Checked before the last change',
}

// Each row: its steps, oldest first, each `T` (the tool) or `P` (the person),
// a kind and an optional value; then `=>` and the flags it raises, in the
// order of the steps they sit on.
const rows = [
  'T made 42%',
  'T made 42%, P changed 46% => changed',
  'T made, P made',
  'P made, P changed',
  'T made, P changed, P changed => changed',
  'T made, P checked, P changed => stale changed',
  'P made 1, T changed 2 => replaced',
  'P made, T made => replaced',
  'T changed, P changed, T changed => changed replaced',
  'T made 42%, P checked 42%',
  'T made 42%, P checked 42%, T made 42%',
  'T made 42%, P checked 42%, T made 44% => stale',
  'T made 42%, P checked, T made 42% => stale',
  'T made 42%, P checked 42%, T made => stale',
  'T made, P checked, P checked',
  'P checked, T made, T checked',
  'T made 1, P checked 1, P changed 2, P changed 1 => stale changed',
]

for (const row of rows)
  test(`an Attribution flags by kind and value alone: ${row}`, () => {
    const [chain, flags = ''] = row.split(' => ')
    const steps = chain.split(', ').map((step, i) => {
      const [who, kind, value] = step.split(' ')
      return {
        kind,
        actor: who === 'T' ? tool : person,
        at: new Date(Date.UTC(2026, 11, 1, i)),
        verb: `Did ${kind}`,
        value,
      }
    })
    const raised = (given) =>
      flagsIn(renderToString(h(ui.Attribution, { steps: given })))
    const expected = flags ? flags.split(' ').map((key) => FLAGS[key]) : []
    assert.deepEqual(raised(steps), expected)
    assert.deepEqual(raised(steps.toReversed()), expected, 'given newest first')
  })

test('an Attribution says its flags in the labels it is given', () => {
  assert.deepEqual(
    flagsIn(
      renderToString(
        h(ui.Attribution, {
          steps: [
            { kind: 'made', actor: tool, at: '2026-12-01' },
            { kind: 'checked', actor: person, at: '2026-12-02' },
            { kind: 'changed', actor: person, at: '2026-12-03' },
            { kind: 'changed', actor: tool, at: '2026-12-04' },
          ],
          personChangedLabel: 'Person',
          toolReplacedLabel: 'Tool',
          staleCheckLabel: 'Stale',
        }),
      ),
    ),
    ['caution: Stale', 'neutral: Person', 'caution: Tool'],
  )
})

test('an Attribution sets each flag on the step it concerns, and the current value apart', () => {
  const html = renderToString(
    h(ui.Attribution, {
      steps: [
        { kind: 'made', actor: person, at: '2026-12-01', value: '40%' },
        { kind: 'checked', actor: person, at: '2026-12-02', value: '40%' },
        { kind: 'changed', actor: tool, at: '2026-12-03', value: '42%' },
        { kind: 'changed', actor: person, at: '2026-12-04', value: '46%' },
      ],
    }),
  )
  assert.deepEqual(flagsBy(html), [
    '',
    FLAGS.stale,
    FLAGS.replaced,
    FLAGS.changed,
  ])
  assert.deepEqual(
    [
      ...html.matchAll(
        /<span class="mc-attribution-value"( data-current="")?>([^<]+)</g,
      ),
    ].map(([, current, value]) => `${value}${current ? ' current' : ''}`),
    ['40%', '40%', '42%', '46% current'],
  )
})

test('a Timeline lists its events in time order under a label per day, each with its actor, act, detail and time', () => {
  const event = (id, at, extra = {}) => ({
    id,
    at,
    actor: person,
    act: `did ${id}`,
    ...extra,
  })
  const events = [
    event('b', '2026-12-02T08:00:00Z', { actor: tool, detail: 'Six values' }),
    event('a', '2026-12-01T08:00:00Z'),
    event('c', '2026-12-03T08:00:00Z', {
      act: h('a', { href: '#thread' }, 'commented'),
    }),
  ]
  const html = renderToString(
    h(ui.Timeline, { events, label: 'History', className: 'extra' }),
  )
  assert.match(
    html,
    /^<div class="mc-timeline extra"><ol role="list" aria-label="History" class="mc-history">/,
  )
  const days = [
    ...html.matchAll(
      /<li class="mc-history-day"><p id="([^"]+)" class="mc-history-date">([^<]+)<\/p><ol role="list" aria-labelledby="([^"]+)" class="mc-history-rows">(.*?)<\/ol><\/li>/g,
    ),
  ].map(([, id, day, labelledBy, rows]) => {
    assert.equal(labelledBy, id)
    return [
      day,
      [
        ...rows.matchAll(
          /<li class="mc-history-row mc-actor-said" data-kind="(\w+)">(.*?)<\/li>/g,
        ),
      ].map(([, kind, row]) => [
        kind,
        text(
          row.replace(
            /<span (?:class="mc-actor-mark"|role="img").*?<\/span>/,
            '',
          ),
        ),
      ]),
    ]
  })
  assert.deepEqual(days, [
    ['1 Dec 2026', [['person', 'A. Example did a 08:00 UTC']]],
    ['2 Dec 2026', [['tool', 'extractor v3 (tool) did b 08:00 UTCSix values']]],
    ['3 Dec 2026', [['person', 'A. Example commented 08:00 UTC']]],
  ])
  assert.match(html, /<a href="#thread">commented<\/a>/)
  assert.doesNotMatch(html, /<button|<input|<script|<details/)
  const reads = (order, given) =>
    text(renderToString(h(ui.Timeline, { events: given, label: 'H', order })))
  assert.match(reads('newest', events), /commented.*did b.*did a/)
  const tied = ['x', 'y'].map((id) => event(id, '2026-12-01T08:00:00Z'))
  assert.match(reads('oldest', tied), /did x.*did y/)
  assert.match(reads('newest', tied), /did x.*did y/)
  assert.match(reads('oldest', tied.toReversed()), /did y.*did x/)
})

test('a Timeline names a day from now: Today, Yesterday, a weekday within the week, else its date; today’s times in words', () => {
  const at = (day, hour = 8) =>
    new Date(Date.UTC(2026, 11, day, hour)).toISOString()
  const events = [24, 22, 18, 16, 15].map((day) => ({
    id: `${day}`,
    at: at(day),
    actor: person,
    act: `did ${day}`,
  }))
  const html = renderToString(
    h(ui.Timeline, {
      events,
      label: 'H',
      now: new Date(at(24, 15)),
      order: 'newest',
    }),
  )
  assert.deepEqual(
    [...html.matchAll(/class="mc-history-date">([^<]+)</g)].map(([, d]) => d),
    ['Today', 'Tuesday', 'Friday', '16 Dec 2026', '15 Dec 2026'],
  )
  assert.match(text(html), /did 24 7 hours ago/)
  assert.match(text(html), /did 22 08:00 UTC/)
  const yesterday = renderToString(
    h(ui.Timeline, {
      events: [{ id: 'y', at: at(23), actor: person, act: 'did' }],
      label: 'H',
      now: new Date(at(24, 15)),
    }),
  )
  assert.match(yesterday, /class="mc-history-date">Yesterday</)
  const tokyo = renderToString(
    h(ui.Timeline, {
      events: [{ id: 't', at: at(1, 20), actor: person, act: 'did' }],
      label: 'H',
      timeZone: 'Asia/Tokyo',
    }),
  )
  assert.match(tokyo, /class="mc-history-date">2 Dec 2026</)
  assert.match(text(tokyo), /did 05:00 GMT\+9/)
})

test('a Timeline gives one actor’s events within 10 minutes one mark and a dot, the name still said', () => {
  const html = renderToString(
    h(ui.Timeline, {
      label: 'H',
      events: [
        { id: 'a', at: '2026-12-01T08:00:00Z', actor: person, act: 'did a' },
        { id: 'b', at: '2026-12-01T08:09:00Z', actor: person, act: 'did b' },
        { id: 'c', at: '2026-12-01T08:30:00Z', actor: person, act: 'did c' },
        { id: 'd', at: '2026-12-01T08:31:00Z', actor: tool, act: 'did d' },
      ],
    }),
  )
  const rows = [...html.matchAll(/<li class="mc-history-row[^>]*>(.*?)<\/li>/g)]
  assert.deepEqual(
    rows.map(([row]) => [
      / data-run=""/.test(row),
      /mc-person-mark|mc-actor-mark/.test(row),
    ]),
    [
      [false, true],
      [true, false],
      [false, true],
      [false, true],
    ],
  )
  assert.match(
    rows[1][1],
    /<span class="mc-visually-hidden"><span class="mc-actor-name">A\. Example<\/span> <\/span>did b/,
  )
})

test('a Timeline with collapseAfter shows the most recent events, the rest behind a disclosure at its old end that opens with no JS', () => {
  const events = ['a', 'b', 'c', 'd'].map((id, i) => ({
    id,
    at: new Date(Date.UTC(2026, 11, 1 + i, 8)).toISOString(),
    actor: person,
    act: `did ${id}`,
  }))
  const oldest = renderToString(
    h(ui.Timeline, { events, label: 'H', collapseAfter: 2 }),
  )
  assert.match(
    oldest,
    /^<div class="mc-timeline"><details class="mc-timeline-earlier"><summary class="mc-button mc-button-text">Show 2 earlier events<\/summary><\/details><ol/,
  )
  assert.deepEqual(
    [...oldest.matchAll(/did (\w)<!-- --> <time/g)].map(([, id]) => id),
    ['a', 'b', 'c', 'd'],
  )
  assert.equal(
    oldest.match(/data-earlier=""/g)?.length,
    4,
    'two days, two rows',
  )
  const newest = renderToString(
    h(ui.Timeline, {
      events,
      label: 'H',
      order: 'newest',
      collapseAfter: 3,
      showEarlierLabel: (n) => `${n} more`,
    }),
  )
  assert.match(
    newest,
    /<\/ol><details class="mc-timeline-earlier"><summary[^>]*>1 more<\/summary><\/details><\/div>$/,
  )
  assert.match(newest, /data-earlier=""><p[^>]*>1 Dec 2026/)
  assert.doesNotMatch(
    renderToString(h(ui.Timeline, { events, label: 'H', collapseAfter: 4 })),
    /<details|data-earlier/,
  )
})

/** Each MatchBadge in the markup, as `tone: words`. */
const badgesIn = (html) =>
  [
    ...html.matchAll(
      /<span class="mc-status-chip mc-status-chip-(\w+)">.*?<\/svg>(.*?)<\/span>/g,
    ),
  ].map(([, tone, words]) => `${tone}: ${words}`)

test('a MatchBadge says how a place lands in the words and tone of its StatusChip', () => {
  const badge = (props) => renderToString(h(ui.MatchBadge, props))
  assert.deepEqual(
    [
      badge({ resolution: 'exact' }),
      badge({ resolution: 'approximate' }),
      badge({ resolution: 'page', page: 2 }),
      badge({ resolution: 'missing' }),
    ].map(badgesIn),
    [
      ['positive: Exact'],
      ['caution: Approximate'],
      ['caution: Page 2 only'],
      ['problem: Not found'],
    ],
  )
  assert.deepEqual(badgesIn(badge({ resolution: 'page' })), [
    'caution: Page only',
  ])
  const given = badge({
    resolution: 'page',
    page: 7,
    pageLabel: 'Solo la página {page}',
    className: 'mine',
  })
  assert.match(given, /mc-status-chip-caution mine/)
  assert.match(given, />Solo la página 7<\/span>/)
  assert.match(
    badge({ resolution: 'exact', exactLabel: 'Exacto' }),
    />Exacto<\/span>/,
  )
})

const sha = 'c'.repeat(64)
const quoted = (selectors, rest) => ({
  id: 'q',
  source: sha,
  anchor: {
    '@context': 'http://www.w3.org/ns/anno.jsonld',
    type: 'Annotation',
    target: { source: { sha256: sha }, selector: selectors },
  },
  ...rest,
})
const quad = {
  type: 'PdfQuadSelector',
  quads: [{ page: 2, points: [0, 0, 1, 0, 1, 1, 0, 1] }],
}
const words = {
  type: 'TextQuoteSelector',
  exact: 'odds of severe toxicity',
  prefix: 'about three times the ',
  suffix: ' in carriers',
}
const cite = { sha256: sha, title: 'A paper', cite: '2026 Example' }

test('an Excerpt is a figure: the anchor quote framed by its context, then a caption with the badge, cite and page, then its children', () => {
  const html = renderToString(
    h(
      ui.Excerpt,
      { place: quoted([quad, words]), source: cite, className: 'extra' },
      h('p', { id: 'after' }, 'Found by a tool'),
    ),
  )
  assert.match(
    html,
    /^<figure class="mc-excerpt extra" data-resolution="exact">/,
  )
  assert.match(
    html,
    /<blockquote class="mc-excerpt-words"><span class="mc-excerpt-context">about three times the <\/span><q class="mc-excerpt-quote">odds of severe toxicity<\/q><span class="mc-excerpt-context"> in carriers<\/span><\/blockquote>/,
  )
  const caption = /<figcaption[^>]*>(.*?)<\/figcaption>/.exec(html)[1]
  assert.deepEqual(badgesIn(caption), ['positive: Exact'])
  assert.equal(
    text(caption.replace(/<svg.*?<\/svg>/, '')),
    'Exact2026 Examplep. 2',
  )
  assert.match(
    html,
    /<\/figcaption><p id="after">Found by a tool<\/p><\/figure>$/,
  )
})

test('an Excerpt falls back from the quote to what a region shows, to the page alone, to nothing', () => {
  const excerpt = (place, props) =>
    renderToString(h(ui.Excerpt, { place, ...props }))
  const region = quoted([quad], { describes: 'Figure 1, the forest plot' })
  assert.match(
    excerpt(region),
    /<p class="mc-excerpt-words">Figure 1, the forest plot<\/p>/,
  )
  const page = { id: 'p', source: sha, page: 2 }
  const onPage = excerpt(page)
  assert.match(onPage, /Only page 2 was found, not the words/)
  assert.deepEqual(badgesIn(onPage), ['caution: Page 2 only'])
  const nothing = excerpt({ id: 'n', source: sha })
  assert.match(nothing, /Nothing in this paper matches/)
  assert.deepEqual(badgesIn(nothing), ['problem: Not found'])
  assert.match(text(nothing), /no page/)
  assert.doesNotMatch(nothing, /2026 Example/)
  // The quote wins over a description, and a given resolution over the derived one.
  const both = excerpt(quoted([quad, words], { describes: 'Figure 1' }), {
    resolution: 'approximate',
  })
  assert.doesNotMatch(both, /Figure 1/)
  assert.deepEqual(badgesIn(both), ['caution: Approximate'])
  // Said by the resolution and never by the page: no sentence can contradict the badge.
  const said = (place) => text(excerpt(place).replace(/<figcaption.*$/, ''))
  const bare = quoted([quad])
  assert.equal(said(bare), '', 'a region anchor with no description')
  assert.equal(said({ ...page, resolution: 'exact' }), '')
  assert.equal(said({ ...page, resolution: 'approximate' }), '')
  assert.equal(
    said({ id: 'n', source: sha, resolution: 'page' }),
    'Only page was found, not the words',
  )
  assert.equal(
    said({ ...bare, resolution: 'page' }),
    'Only page 2 was found, not the words',
  )
  // A page the app lowered to missing is not said to be found.
  assert.match(
    excerpt(page, { resolution: 'missing' }),
    /Nothing in this paper/,
  )
  assert.match(
    excerpt(page, {
      pageOnlyLabel: 'Solo la página {page}',
      pageLabel: 'pág. {page}',
    }),
    /Solo la página 2.*pág\. 2/,
  )
})

test('an Excerpt gives each badge word to its badge, and shows the words sought beside the sentence that says only a page or nothing was found', () => {
  const excerpt = (place, props) =>
    renderToString(h(ui.Excerpt, { place, ...props }))
  const spoken = {
    badgeExactLabel: 'Exacto',
    badgeApproximateLabel: 'Aproximado',
    badgePageLabel: 'Solo la página {page}',
    badgeMissingLabel: 'No hallado',
  }
  const anchored = quoted([quad, words])
  const page = { id: 'p', source: sha, page: 2, quote: 'median follow-up' }
  const nothing = { id: 'n', source: sha, quote: 'deaths' }
  for (const [place, props, badge] of [
    [anchored, {}, 'positive: Exacto'],
    [anchored, { resolution: 'approximate' }, 'caution: Aproximado'],
    [page, {}, 'caution: Solo la página 2'],
    [nothing, {}, 'problem: No hallado'],
  ])
    assert.deepEqual(badgesIn(excerpt(place, { ...spoken, ...props })), [badge])
  assert.match(
    excerpt(page),
    /<p class="mc-excerpt-words mc-excerpt-said">Only page 2 was found, not the words(<!-- -->)? <q class="mc-excerpt-sought">median follow-up<\/q><\/p>/,
  )
  assert.match(
    excerpt(nothing),
    /Nothing in this paper matches(<!-- -->)? <q class="mc-excerpt-sought">deaths<\/q><\/p>/,
  )
  // Words that were found are the quote's, and never sought.
  assert.doesNotMatch(
    excerpt({ ...anchored, quote: 'deaths' }),
    /mc-excerpt-sought/,
  )
})

const evidence = {
  sources: [cite],
  places: [
    quoted([quad, words], { id: 'found' }),
    { id: 'page', source: sha, page: 2 },
    { id: 'page-late', source: sha, page: 5 },
    { id: 'gone', source: sha },
  ],
  subjects: ['found', 'page', 'pages', 'gone', 'unlinked'].map((id) => ({
    id,
    text: id,
  })),
  links: [
    { subject: 'found', place: 'found' },
    { subject: 'found', place: 'gone' },
    { subject: 'page', place: 'page' },
    { subject: 'page', place: 'gone' },
    { subject: 'pages', place: 'page-late' },
    { subject: 'pages', place: 'page' },
    { subject: 'gone', place: 'gone' },
  ],
}

test('Backlinks counts its rows in its label and follows each SourceRef with a grey Chip per relation', () => {
  const html = renderToString(
    h(ui.Backlinks, {
      evidence: {
        ...evidence,
        links: [
          ...evidence.links,
          { subject: 'pages', place: 'gone', relation: 'qualifies' },
        ],
      },
      place: 'gone',
      except: 'gone',
      label: 'Also cited by',
    }),
  ).replaceAll('<!-- -->', '')
  const label = /<p id="([^"]+)" class="mc-backlinks-label">([^<]+)<\/p>/.exec(
    html,
  )
  assert.equal(label[2], 'Also cited by (3)')
  assert.match(
    html,
    new RegExp(
      `<ul role="list" aria-labelledby="${label[1]}" class="mc-backlinks-list">`,
    ),
  )
  assert.deepEqual(
    [...html.matchAll(/<li>(.*?)<\/li>/g)].map(([, row]) =>
      [...row.matchAll(/<span class="mc-chip mc-chip-grey">([^<]+)</g)].map(
        ([, relation]) => relation,
      ),
    ),
    [[], [], ['qualifies']],
  )
})

test('a SourceRef is a button named by its words and described by its summary before any hover, or a plain text with no place', () => {
  const ref = (props) =>
    renderToString(
      h(ui.SourceRef, { evidence, subject: 'found', ...props }, 'the odds'),
    )
  const summary = (props) => {
    const html = ref(props)
    const id = /<button[^>]* aria-describedby="([^" ]+)"/.exec(html)?.[1]
    return new RegExp(
      `<span id="${id}" class="mc-source-ref-said">([^<]*)</span>`,
    ).exec(html)?.[1]
  }
  const html = ref()
  assert.match(html, /^<button [^>]*type="button"/)
  assert.match(html, /aria-haspopup="dialog"[^>]*aria-expanded="false"/)
  assert.doesNotMatch(html, /aria-label|role="dialog"|<script/)
  assert.equal(text(html.replace(/<span id.*$/, '')), 'the odds')
  // Places count when they were found, and a place that was not is no place.
  assert.equal(summary(), '1 place')
  assert.equal(summary({ subject: 'page' }), 'page 2 only, no exact place')
  assert.equal(summary({ subject: 'pages' }), 'page 2, 5 only, no exact place')
  assert.equal(summary({ subject: 'gone' }), 'not found in the paper')
  assert.equal(
    summary({ summaryOneLabel: 'un lugar', moreLabel: 'y {count} más' }),
    'un lugar',
  )
  assert.equal(summary({ subject: 'gone', summaryMissingLabel: 'no' }), 'no')
  assert.match(ref({ href: '#there' }), /^<a [^>]*href="#there"/)
  assert.equal(ref({ subject: 'unlinked' }), 'the odds')
})

test('a SourceRef of the note look draws its children as a bracketed superscript and is named by its label', () => {
  const html = renderToString(
    h(
      ui.SourceRef,
      { evidence, subject: 'found', look: 'note', label: 'Note 1' },
      '1',
    ),
  )
  assert.match(html, /<button [^>]*aria-label="Note 1"/)
  assert.match(
    html,
    /<sup class="mc-source-ref-note">\[(<!-- -->)?1(<!-- -->)?\]<\/sup>/,
  )
})

test('a CommentThread renders its subject as a heading and its comments in time order; read-only it has no form, open with onReply a labelled box, resolved a native fold', () => {
  const sample = { kind: 'person', name: 'B. Sample' }
  const comments = [
    { id: 'b', author: sample, at: '2026-12-02T09:05:00Z', body: 'Agreed.' },
    {
      id: 'a',
      author: person,
      at: '2026-12-01T10:40:00Z',
      body: 'Is 46% right?',
    },
  ]
  // The marks' initials are decoration: the names beside them are read.
  const said = (html) =>
    text(
      html.replace(
        /<span (?:class="mc-actor-mark"|role="img").*?<\/span>/g,
        '',
      ),
    )
  const thread = (props) =>
    renderToString(
      h(ui.CommentThread, { about: 'The dose', level: 3, comments, ...props }),
    )
  const read = thread({ id: 'dose' })
  assert.match(read, /^<div id="dose" class="mc-comment-thread">/)
  assert.match(
    read,
    /<h3 class="mc-card-title mc-type-subheading">The dose<\/h3>/,
  )
  assert.match(read, /<details class="mc-card-box mc-card-fold" open="">/)
  const head = text(/<summary[^>]*>(.*?)<\/summary>/.exec(read)[1])
  assert.equal(
    head,
    'The dose2 comments · last by B. Sample, 2 Dec 2026, 09:05 UTCOpen',
  )
  assert.match(
    said(/<\/summary>(.*)<\/details>/.exec(read)[1]),
    /^1 Dec 2026A\. Example 10:40 UTCIs 46% right\?2 Dec 2026B\. Sample 09:05 UTCAgreed\.$/,
  )
  assert.doesNotMatch(read, /<form|<button|<textarea|<script/)

  const open = thread({ onReply: () => {}, me: person, onResolve: () => {} })
  const form = /<form id="([^"]+)" noValidate=""/.exec(open)?.[1]
  assert.ok(form)
  const box = /<textarea[^>]* id="([^"]+)"/.exec(open)?.[1]
  assert.match(
    open,
    new RegExp(
      `<label id="${box}-label" class="mc-label mc-type-label" for="${box}">Your reply</label>`,
    ),
  )
  assert.match(open, /<textarea rows="2"/)
  const row =
    /<div class="mc-card-actions">(.*?)<\/div><\/div><\/details>/.exec(open)[1]
  assert.match(
    row,
    new RegExp(
      `^<button type="button" class="mc-button mc-button-secondary">.*Resolve.*</button><div class="mc-status-line mc-status-line-idle">.*You reply as A\\. Example.*<button type="submit" class="mc-button mc-button-primary" form="${form}">Reply</button>$`,
    ),
  )

  const resolved = thread({
    resolved: { by: sample, at: '2026-12-02T14:05:00Z' },
    onReopen: () => {},
  })
  assert.match(resolved, /<details class="mc-card-box mc-card-fold">/)
  const summary = text(/<summary[^>]*>(.*?)<\/summary>/.exec(resolved)[1])
  assert.equal(
    summary,
    'The dose2 comments · resolved by B. Sample, 2 Dec 2026, 14:05 UTCResolvedAgreed.',
  )
  assert.match(
    said(/<\/summary>(.*)<\/details>/.exec(resolved)[1]),
    /Is 46% right\?.*Agreed\..*Reopen/,
  )
  assert.doesNotMatch(resolved, /<form|<textarea/)
})

test('a time reads date, time and zone in its zone, or relative to now, its datetime the instant either way', () => {
  const at = '2026-12-02T14:05:00Z'
  const later = (seconds) => new Date(Date.parse(at) + seconds * 1000)
  const time = (props) =>
    /<time class="mc-when" datetime="([^"]+)">([^<]+)<\/time>/i
      .exec(
        renderToString(
          h(ui.Attribution, {
            steps: [{ kind: 'made', actor: tool, at }],
            ...props,
          }),
        ),
      )
      .slice(1)
  for (const [props, said] of [
    [{}, '2 Dec 2026, 14:05 UTC'],
    [{ timeZone: 'Asia/Tokyo' }, '2 Dec 2026, 23:05 GMT+9'],
    [{ timeZone: 'America/New_York' }, '2 Dec 2026, 09:05 GMT-5'],
    [{ now: later(0) }, 'now'],
    [{ now: later(20) }, '20 seconds ago'],
    [{ now: later(3 * 3600) }, '3 hours ago'],
    [{ now: later(30 * 3600) }, 'yesterday'],
    [{ now: later(-2 * 86400) }, 'in 2 days'],
    [{ now: later(40 * 86400) }, 'last month'],
    [{ now: later(400 * 86400) }, 'last year'],
  ]) {
    assert.deepEqual(
      time(props),
      ['2026-12-02T14:05:00.000Z', said],
      JSON.stringify(props),
    )
  }
  assert.match(
    text(
      renderToString(
        h(ui.Attribution, {
          steps: [{ kind: 'made', actor: tool, at }],
          toolLabel: 'outil',
        }),
      ),
    ),
    /extractor v3 \(outil\)/,
  )
  for (const step of [
    { kind: 'made', actor: tool, at: '' },
    { kind: 'made', actor: tool, at: '2026-13-40' },
  ])
    assert.throws(
      () => renderToString(h(ui.Attribution, { steps: [step] })),
      RangeError,
      step.at,
    )
  assert.throws(
    () =>
      renderToString(
        h(ui.Attribution, {
          steps: [{ kind: 'made', actor: tool, at }],
          timeZone: 'Mars/Olympus',
        }),
      ),
    RangeError,
  )
})

test('the states render on the server, each one box of its state', () => {
  const loading = renderToString(
    h(ui.LoadingState, { label: 'Loading papers', count: 2, reserve: '9rem' }),
  )
  assert.match(loading, /data-state="loading"/)
  assert.match(loading, /min-block-size:9rem/)
  assert.match(loading, /<p class="mc-loading-label">.*Loading papers.*<\/p>/)
  assert.match(loading, /<div role="status"[^>]*><\/div>/)
  assert.doesNotMatch(loading, /aria-busy/)
  assert.equal(loading.match(/mc-skeleton-line/g)?.length, 2)
  for (const [shape, piece, count] of [
    ['rows', 'class="mc-loading-row"', 4],
    ['cards', 'mc-skeleton-block', 4],
  ])
    assert.equal(
      renderToString(h(ui.LoadingState, { shape, count })).match(
        new RegExp(piece, 'g'),
      )?.length,
      count,
      shape,
    )

  const error = renderToString(h(ui.ErrorState, null, 'Down'))
  assert.match(error, /role="alert"/)
  assert.match(error, /mc-notice mc-notice-problem/)
  assert.match(error, /data-state="error"/)
  assert.ok(error.includes('This didn&#x27;t load'))
  assert.doesNotMatch(error, /<button|<details/)
  const retry = renderToString(
    h(ui.ErrorState, { onRetry() {}, details: '503' }, 'Down'),
  )
  assert.match(retry, /mc-notice-actions"><button[^>]*>.*Try again/)
  assert.match(retry, /<details[^>]*>.*Details.*503/)

  const empty = renderToString(
    h(
      ui.EmptyState,
      {
        title: 'None yet',
        action: h(ui.Button, { href: '/new' }, 'Add'),
        secondaryAction: h(
          ui.Button,
          { variant: 'text', href: '/import' },
          'Import',
        ),
      },
      'Nothing here.',
    ),
  )
  for (const text of [
    'None yet',
    'Nothing here.',
    'href="/new"',
    'href="/import"',
  ])
    assert.ok(empty.includes(text), text)
  assert.match(empty, /data-state="empty"/)
  assert.doesNotMatch(
    renderToString(h(ui.EmptyState, { title: 'None' })),
    /mc-view-state-actions|mc-view-state-body/,
  )
  assert.equal(
    renderToString(h(ui.Skeleton, { shape: 'circle', width: '3rem' })),
    '<span aria-hidden="true" class="mc-skeleton mc-skeleton-circle" style="inline-size:3rem"></span>',
  )
})

test('the not-found page renders on the server', () => {
  const plain = renderToString(h(ui.NotFound))
  assert.match(plain, /<h1[^>]*>Page not found<\/h1>/)
  assert.ok(plain.includes('This page does not exist, or it has moved.'))
  assert.match(
    plain,
    /<a (?=[^>]*class="mc-button mc-button-primary")(?=[^>]*href="\/")[^>]*>Go to the home page<\/a>/,
  )
  assert.doesNotMatch(plain, /<main|<header/)

  const custom = renderToString(
    h(
      ui.NotFound,
      {
        homeHref: '/pdf',
        homeLabel: 'Go to the reader',
        title: 'This paper is not here',
        actions: h(
          ui.Button,
          { variant: 'secondary', href: '/search' },
          'Search',
        ),
      },
      'It was withdrawn.',
    ),
  )
  for (const text of ['This paper is not here', 'It was withdrawn.'])
    assert.ok(custom.includes(text), text)
  assert.match(
    custom,
    /<a [^>]*href="\/pdf"[^>]*>Go to the reader<\/a>.*href="\/search"/,
  )
  assert.doesNotMatch(custom, /Page not found|does not exist|home page/)
})

test('a Field wires its label, control and error together', () => {
  const html = renderToString(
    h(ui.Field, { error: 'Bad' }, h(ui.Label, null, 'N'), h(ui.Input)),
  )
  const id = /<input[^>]* id="([^"]+)"/.exec(html)?.[1]
  assert.ok(id)
  assert.ok(html.includes(`for="${id}"`))
  assert.ok(html.includes(`aria-describedby="${id}-error"`))
  assert.ok(html.includes('aria-invalid="true"'))
})

test('a Field puts its description between the label and the control, and before the error', () => {
  const field = (props, control = h(ui.Input)) =>
    renderToString(h(ui.Field, props, h(ui.Label, null, 'N'), control))
  const html = field({ description: 'Hint' })
  const id = /<input[^>]* id="([^"]+)"/.exec(html)?.[1]
  assert.ok(id)
  assert.match(
    html,
    new RegExp(
      `</label><div class="mc-field-hint"><p id="${id}-description" class="mc-field-description mc-type-caption">Hint</p></div><input`,
    ),
  )
  assert.ok(html.includes(`aria-describedby="${id}-description"`))
  assert.ok(
    field({ description: 'Hint', error: 'Bad' }).includes(
      `aria-describedby="${id}-description ${id}-error"`,
    ),
  )
  assert.ok(
    field(
      { description: 'Hint' },
      h(ui.Input, { 'aria-describedby': 'own' }),
    ).includes(`aria-describedby="${id}-description own"`),
  )
  for (const none of [
    {},
    { description: '' },
    { description: false },
    { description: [] },
    { description: h(Fragment) },
  ])
    assert.doesNotMatch(field(none), /-description|mc-field-description/)
})

test('a Choice group in a Field is described by the Field description', () => {
  const options = [
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' },
  ]
  for (const look of [
    { look: 'list' },
    { look: 'list', multiple: true },
    { look: 'segments' },
    { look: 'cards' },
    { look: 'pills' },
  ]) {
    const html = renderToString(
      h(
        ui.Field,
        { description: 'Hint' },
        h(ui.Label, null, 'N'),
        h(ui.Choice, { label: 'L', options, name: 'n', ...look }),
      ),
    )
    const id = /<p id="([^"]+)-description"/.exec(html)?.[1]
    assert.ok(id)
    assert.match(
      html,
      new RegExp(`<fieldset[^>]*aria-describedby="${id}-description"`),
    )
  }
})

test('each Choice look renders a fieldset of native inputs under its label, checked from defaultValue, with no script', () => {
  const options = [
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week', count: 3 },
  ]
  for (const [look, type, defaultValue] of [
    ['list', 'radio', 'week'],
    ['segments', 'radio', 'week'],
    ['cards', 'radio', 'week'],
    ['pills', 'checkbox', ['week']],
  ]) {
    const html = renderToString(
      h(ui.Choice, {
        look,
        label: 'Span',
        name: 'span',
        options: options.map((o) => ({ ...o, description: `${o.label}.` })),
        defaultValue,
      }),
    )
    assert.match(
      html,
      new RegExp(
        `^<fieldset class="mc-choice-group mc-choice-${look}"><legend class="mc-label mc-type-label">Span</legend>`,
      ),
      look,
    )
    const checked = /<input[^>]* checked=""[^>]*>/.exec(html)?.[0] ?? ''
    for (const attribute of [`type="${type}"`, 'name="span"', 'value="week"'])
      assert.ok(checked.includes(attribute), `${look} ${attribute}`)
    assert.match(html, /<span class="mc-choice-count mc-numeric">3<\/span>/)
    assert.doesNotMatch(html, /<script|title=|aria-pressed/, look)
  }
})

test('a long Choice list renders every option on the server, folding only once hydrated', () => {
  const options = Array.from({ length: 10 }, (_, i) => ({
    value: `v${i}`,
    label: `Option ${i}`,
  }))
  const html = renderToString(
    h(ui.Choice, { label: 'L', options, multiple: true, defaultValue: ['v9'] }),
  )
  assert.equal(html.match(/<label class="mc-choice"/g)?.length, 10)
  assert.doesNotMatch(html, /hidden=""|Show \d+ more/)
})

test('a Form renders without noValidate, so the browser checks it until it hydrates', () => {
  const html = renderToString(
    h(ui.Form, { onSubmit: () => {} }, h('button', { type: 'submit' }, 'Go')),
  )
  assert.match(html, /^<form class="mc-form">/)
  assert.doesNotMatch(html, /novalidate/i)
})

test('a Choice inside a Field leaves its error to the Field, said once', () => {
  const html = renderToString(
    h(ui.Field, {
      error: 'Pick one.',
      children: h(ui.Choice, {
        label: 'L',
        options: [{ value: 'a', label: 'A' }],
        error: 'Own.',
      }),
    }),
  )
  assert.equal(html.match(/class="mc-error/g)?.length, 1)
  assert.match(html, /Pick one\./)
  assert.doesNotMatch(html, /Own\./)
})

test("no react-aria-components import is reachable from Choice's module", () => {
  const dist = dirname(
    createRequire(import.meta.url).resolve('@metacensus/library-ui'),
  )
  const seen = new Set()
  const bare = new Set()
  const walk = (file) => {
    if (seen.has(file)) return
    seen.add(file)
    const source = readFileSync(file, 'utf8')
    for (const [, specifier] of source.matchAll(
      /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g,
    )) {
      if (specifier.startsWith('.')) walk(join(dirname(file), specifier))
      else bare.add(specifier)
    }
  }
  walk(join(dist, 'input/Choice.js'))
  assert.ok(seen.size > 1)
  assert.deepEqual(
    [...bare].filter((s) => s.startsWith('react-aria')),
    [],
  )
})

test('a SearchInput renders a labelled search input, its clear button only with text, and no script', () => {
  const labelled = renderToString(h(ui.SearchInput, { label: 'Filter' }))
  const id = /<input[^>]* id="([^"]+)"/.exec(labelled)?.[1]
  assert.ok(id)
  assert.ok(labelled.includes(`for="${id}"`))
  assert.match(labelled, /<input[^>]* type="search"/)
  assert.doesNotMatch(labelled, /<button/)

  const given = renderToString(h(ui.SearchInput, { label: 'Filter', id: 'q' }))
  assert.match(given, /<input[^>]* id="q"/)
  assert.ok(given.includes('for="q"'))

  const named = renderToString(
    h(ui.SearchInput, { 'aria-label': 'Filter rows', defaultValue: 'ab' }),
  )
  assert.doesNotMatch(named, /<label/)
  assert.match(named, /<input[^>]* aria-label="Filter rows"/)
  assert.match(named, /<input[^>]* value="ab"/)
  const button = /<button[^>]*>/.exec(named)?.[0] ?? ''
  for (const attribute of ['type="button"', 'aria-label="Clear search"'])
    assert.ok(button.includes(attribute), attribute)
  assert.doesNotMatch(labelled + named, /<script/)
})

test('an organization signature is two keys on one ring, each KeysIcon cutting its ring with a clip path of its own id', () => {
  const html = renderToString(
    h(
      'div',
      null,
      h(ui.KeysIcon),
      h(ui.KeysIcon),
      h(ui.Button, { badges: ['org-signature'] }, 'Sign'),
    ),
  )
  const ids = [...html.matchAll(/<clipPath id="([^"]+)"/g)].map((m) => m[1])
  assert.equal(ids.length, 4, 'one for each strip, panel and bare icon')
  assert.equal(new Set(ids).size, 4, 'no id repeats')
  for (const id of ids) assert.ok(html.includes(`url(#${id})`), id)
  assert.match(html, /class="mc-keys-gap"/)
  const mark = renderToString(
    h(ui.ProtectionMark, { protections: ['user-signature', 'org-signature'] }),
  )
  assert.equal(mark.match(/<clipPath/g).length, 1)
  assert.equal(
    renderToString(h(ui.KeyIcon)).match(/ZM10\.902 10\.902L/g).length,
    1,
    'the member key carries its rail',
  )
})

test('a Button with badges draws them and their panel beside its button, described, not named, by what the press makes, after a description of its own', () => {
  const render = (props) =>
    renderToString(
      h(ui.Button, { badges: ['user-signature'], ...props }, 'Record value'),
    )
  const html = render()
  const said =
    /<span id="([^"]+)" hidden="">Signs with your passkey<\/span>/.exec(
      html,
    )?.[1]
  assert.ok(said, 'the description is a hidden span')
  assert.match(
    html,
    /^<span class="mc-button-badged"><button type="button" class="mc-button mc-button-primary mc-button-marked mc-button-signs"/,
  )
  assert.ok(html.includes(`aria-describedby="${said}"`))
  const button = /<button[\s\S]*?<\/button>/.exec(html)[0]
  assert.doesNotMatch(
    button,
    /<svg|<a |mc-badge/,
    'nothing in the button element',
  )
  assert.match(
    html,
    /<\/button><span class="mc-badge-strip" aria-hidden="true"><span class="mc-badge" data-badge="user-signature"><svg/,
  )
  assert.match(html, /class="mc-badge-panel"[\s\S]*User signature/)
  assert.doesNotMatch(html, /<a |aria-label|tabindex/)
  const joined = render({ 'aria-describedby': 'hint', badgesLabel: 'Signs it' })
  assert.match(joined, /aria-describedby="hint [^"]+"/)
  assert.match(joined, /hidden="">Signs it<\/span>/)
  const all = render({
    badges: ['user-signature', 'user-signature', 'org-signature', 'hash-chain'],
    badgesHref: '/marks',
    badgesLinkLabel: 'What these mean',
    badgesLinkProps: { rel: 'help' },
  })
  assert.match(
    all,
    /Signs twice with your passkey\. An organization signs it\. Recorded in the hash chain/,
  )
  assert.equal(all.match(/class="mc-badge" data-badge/g).length, 4)
  assert.match(all, /User signature<span class="mc-badge-count"> \(2\)<\/span>/)
  assert.match(all, /Org signature[\s\S]*Hash chain/)
  assert.match(
    all,
    /<a rel="help" class="mc-badge-link" href="\/marks">What these mean<\/a>/,
  )
  const chain = render({ badges: ['hash-chain'] })
  assert.doesNotMatch(chain, /mc-button-signs/)
  const plain = renderToString(h(ui.Button, null, 'Save'))
  assert.doesNotMatch(plain, /mc-button-badged|aria-describedby|<svg/)
  assert.doesNotMatch(
    renderToString(h(ui.Button, { badges: [] }, 'Save')),
    /mc-button-badged/,
  )
})

test('a KeyControl renders its pill, named by its state, with no script and its explanation closed', () => {
  const render = (props) =>
    renderToString(
      h(ui.KeyControl, { state: 'ready', href: '/signing', ...props }),
    )
  const ready = render()
  assert.match(ready, /class="mc-key-control" data-state="ready"/)
  assert.match(ready, /<button[^>]* class="mc-key-control-trigger"/)
  assert.ok(text(ready).includes('Key set up'))
  assert.doesNotMatch(ready, /<script|role="dialog"|How signing works/)
  const unset = render({ state: 'unset', unsetLabel: 'No key here' })
  assert.match(unset, /data-state="unset"/)
  assert.ok(text(unset).includes('No key here'))
})

test('a Button is aria-busy while pending or when its caller says so, and not otherwise', () => {
  const busy = (props) =>
    /<button[^>]* aria-busy="true"/.test(
      renderToStaticMarkup(h(ui.Button, props, 'Save')),
    )
  assert.ok(busy({ 'aria-busy': true }))
  assert.ok(
    busy({ state: 'pending', pendingLabel: 'Saving', doneLabel: 'Saved' }),
  )
  assert.ok(!busy({}))
  assert.ok(!busy({ 'aria-busy': false }))
})

test('an IconButton renders a button, or with href a link, named by its label, its icon hidden and its tooltip closed', () => {
  const render = (props) =>
    renderToString(
      h(ui.IconButton, { icon: h(ui.CheckIcon), label: 'Check', ...props }),
    )
  const opens = (html, element, attributes) => {
    const tag = new RegExp(`^<${element} [^>]*>`).exec(html)?.[0] ?? ''
    for (const attribute of attributes)
      assert.ok(tag.includes(attribute), `${element} ${attribute}`)
    return tag
  }
  const button = render()
  const tag = opens(button, 'button', [
    'type="button"',
    'class="mc-button mc-button-secondary mc-button-icon-start mc-icon-button"',
    'aria-label="Check"',
  ])
  assert.doesNotMatch(tag, /aria-pressed/)
  assert.match(button, /<svg[^>]* aria-hidden="true"/)
  assert.doesNotMatch(button, /role="tooltip"|<script/)
  const link = opens(render({ href: '/check', variant: 'text' }), 'a', [
    'href="/check"',
    'class="mc-button mc-button-text mc-button-icon-start mc-icon-button"',
    'aria-label="Check"',
  ])
  assert.doesNotMatch(link, /aria-pressed/)
  assert.doesNotMatch(render({ href: '/check', pressed: true }), /aria-pressed/)
  for (const pressed of [false, true])
    opens(render({ pressed }), 'button', [
      `aria-pressed="${pressed}"`,
      'aria-label="Check"',
    ])
})

test('a Menu and a Popover render their trigger alone, collapsed, with no script', () => {
  for (const [node, popup] of [
    [
      h(ui.Menu, { trigger: 'Actions', items: [{ id: 'a', label: 'A' }] }),
      'true',
    ],
    [h(ui.Popover, { trigger: 'i', label: 'About' }, 'Text'), 'dialog'],
  ]) {
    const html = renderToString(node)
    const button = /^<button[^>]*>/.exec(html)?.[0] ?? ''
    for (const attribute of [
      'class="mc-button mc-button-secondary',
      `aria-haspopup="${popup}"`,
      'aria-expanded="false"',
    ])
      assert.ok(button.includes(attribute), attribute)
    assert.doesNotMatch(html, /role="(menu|dialog)"|<script|mc-layer/)
  }
})

test('a Menu given `at` renders nothing on the server, open or closed', () => {
  for (const at of [null, { x: 10, y: 20 }])
    assert.equal(
      renderToString(
        h(ui.Menu, {
          at,
          onClose: () => {},
          label: 'Cards',
          items: [{ id: 'a', label: 'A' }],
        }),
      ),
      '',
    )
})

test('an EntityRef renders a link whose text opens with its hidden kind, with no script, and a popup only with facts or a status', () => {
  const ref = (props) =>
    renderToString(
      h(ui.EntityRef, { href: '/papers/1', kind: 'Paper', ...props }, 'Dosing'),
    )
  for (const props of [
    { facts: ['2 pages'] },
    { status: { tone: 'positive', label: 'Done' } },
  ]) {
    const html = ref(props)
    const link = /^<a [^>]*>/.exec(html)?.[0] ?? ''
    for (const attribute of [
      'href="/papers/1"',
      'aria-haspopup="dialog"',
      'aria-expanded="false"',
    ])
      assert.ok(link.includes(attribute), attribute)
    assert.equal(text(html), 'Paper: Dosing')
    assert.doesNotMatch(html, /role="dialog"|<script/)
  }
  const plain = ref({ linkProps: { rel: 'next', 'data-probe': 'x' } })
  assert.match(
    plain,
    /^<a rel="next" data-probe="x" href="\/papers\/1" class="mc-entity-ref"><span class="mc-entity-ref-kind">Paper: <\/span>Dosing<\/a>$/,
  )
})

test('a PaperRef renders, with no script, a link named by its kind and its lettered name', () => {
  const paper = (id) => ({
    id,
    published: { year: '2023', month: 'Mar', day: '4' },
    authors: [{ family: 'Smith', given: 'Jane A', literal: '' }],
    title: 'Sleep duration and next-day recall',
  })
  const html = renderToString(
    h(
      ui.PaperNames,
      { papers: [paper('a'), paper('b')] },
      h(ui.PaperRef, { paper: paper('a'), href: '/papers/a' }),
    ),
  )
  const link = /<a [^>]*>/.exec(html)?.[0] ?? ''
  assert.ok(link.includes('href="/papers/a"'))
  assert.equal(text(html), 'Paper: 2023a\u00a0Smith')
  assert.doesNotMatch(html, /role="dialog"|<script/)
})

const note = 'Responses are weighted to the census of that year, by region.'
const reviewed = [
  {
    id: 'verdict',
    label: 'Verdict',
    kind: 'value',
    values: ['Supports', 'Qualifies'],
  },
  { id: 'level', label: 'Level', kind: 'value', values: ['1B', '1B'] },
  { id: 'note', label: 'Note', kind: 'text', values: [note, `${note} Late.`] },
  {
    id: 'aim',
    label: 'Aim',
    kind: 'text',
    values: ['Count homes.', 'Map every road.'],
  },
  { id: 'spacing', label: 'Spacing', kind: 'text', values: ['a  b', 'a b'] },
  {
    id: 'tags',
    label: 'Tags',
    kind: 'list',
    values: [
      ['A', 'B'],
      ['B', 'C'],
    ],
  },
  {
    id: 'order',
    label: 'Order',
    kind: 'list',
    values: [
      ['A', 'B'],
      ['B', 'A'],
    ],
  },
]
const compare = (props) =>
  renderToString(
    h(ui.Compare, {
      versions: [
        { name: 'Reviewer A', pick: 'A’s' },
        { name: 'Reviewer B', pick: 'B’s', only: 'only in B' },
      ],
      fields: reviewed,
      value: {},
      onChange: () => {},
      level: 3,
      ...props,
    }),
  ).replaceAll('<!-- -->', '')
const groups = (html) =>
  Object.fromEntries(
    html
      .split(/(?=<div role="radiogroup")/)
      .slice(1)
      .map((group) => [/<h3[^>]*>([^<]*)/.exec(group)[1], group]),
  )

test('differingFields gives the ids a reader sees differ: a value at all, a text by more than spacing, a list by which keys it holds', () => {
  assert.deepEqual(ui.differingFields(reviewed), [
    'verdict',
    'note',
    'aim',
    'tags',
  ])
  assert.deepEqual(ui.differingFields(reviewed.slice(1, 2)), [])
})

test('a Compare renders each differing field as a radio group under its heading, a value whole, a little-changed text inline, with no script', () => {
  const html = compare({ value: { verdict: 'b' } })
  const fields = groups(html)
  assert.deepEqual(Object.keys(fields), ['Verdict', 'Note', 'Aim', 'Tags'])
  for (const [label, group] of Object.entries(fields)) {
    const heading = /<h3 id="([^"]+)"/.exec(group)[1]
    assert.match(
      group,
      new RegExp(`^<div role="radiogroup" aria-labelledby="${heading}"`),
    )
    const radios = [
      ...group.matchAll(
        /<input type="radio" aria-label="([^"]+)"[^>]* name="([^"]+)"/g,
      ),
    ]
    assert.deepEqual(
      radios.map(([, name]) => name),
      ['A’s', 'B’s'],
      label,
    )
    assert.equal(new Set(radios.map(([, , name]) => name)).size, 1, label)
    assert.match(
      group,
      label === 'Verdict' ? /checked="" value="b"/ : /^(?!.*checked)/s,
    )
    assert.match(
      group,
      new RegExp(
        `<span class="mc-compare-said">${label === 'Verdict' ? 'Resolved' : 'Differs'}</span>`,
      ),
    )
    assert.doesNotMatch(group, /mc-status-chip/)
  }
  assert.match(fields.Verdict, /data-kept="b"/)
  assert.match(fields.Verdict, /mc-compare-resolved/)
  assert.doesNotMatch(fields.Aim, /data-kept|mc-compare-resolved/)
  assert.equal(
    fields.Verdict.match(
      /<label class="mc-compare-version"( data-compare-kept="")?>/g,
    ).join(' '),
    '<label class="mc-compare-version"> <label class="mc-compare-version" data-compare-kept="">',
  )
  assert.equal(
    text(fields.Verdict),
    'VerdictResolvedReviewer ASupportsReviewer BQualifies',
  )
  assert.doesNotMatch(fields.Verdict, /<(del|ins)\b/)
  assert.match(
    fields.Note,
    /<div class="mc-compare-inline"><p><span>[^<]*<ins class="mc-diff-added"><span class="mc-diff-said">only in B: <\/span>Late\.?<\/ins>/,
  )
  assert.match(fields.Note, /<label class="mc-pill"><input type="radio"/)
  assert.doesNotMatch(fields.Note, /mc-compare-version/)
  assert.equal(fields.Aim.match(/class="mc-compare-version"/g).length, 2)
  assert.match(fields.Aim, /only in Reviewer A: <\/span>Count homes/)
  assert.match(html, /^<div class="mc-compare"><p class="mc-compare-legend">/)
  assert.doesNotMatch(html, /<script/)
  assert.match(
    html,
    /<details class="mc-card-box mc-card-fold"><summary[^>]*><h3[^>]*>3 fields match<\/h3><span class="mc-card-folded">Level, Spacing, Order<\/span>/,
  )
  assert.match(html, /<dl class="mc-dl mc-dl-rows">/)
  const progress =
    /<div class="mc-compare-progress">(.*?)<div class="mc-compare-fields">/.exec(
      html,
    )[1]
  assert.match(
    progress,
    /role="meter" aria-label="Differences resolved" aria-valuenow="1" aria-valuemin="0" aria-valuemax="4" aria-valuetext="1 of 4"/,
  )
  assert.match(progress, /mc-meter-progress/)
  assert.match(said(progress), /1 of 4 differences resolvedNext unresolved$/)
  assert.match(
    html,
    /<span role="status"><span class="mc-swap[^"]*"><span>1 of 4 differences resolved</,
  )
})

test('a Compare offers keepAll only for two or more differences, and says when every difference is resolved or none is', () => {
  const keepAll = ['Keep all A', 'Keep all B']
  const buttons = (html) =>
    [...html.matchAll(/<button[^>]*>([^<]*)</g)].map(([, b]) => b)
  assert.deepEqual(buttons(compare({ keepAll })), [
    'Next unresolved',
    ...keepAll,
  ])
  assert.deepEqual(
    buttons(compare({ keepAll, fields: reviewed.slice(0, 2) })),
    ['Next unresolved'],
  )
  const all = { verdict: 'a', note: 'b', aim: 'a', tags: 'b' }
  const done = compare({ value: all })
  assert.match(
    done,
    /mc-status-line-done">.*<span role="status">.*<span>All 4 differences resolved</s,
  )
  assert.match(done, /mc-meter-positive/)
  assert.deepEqual(buttons(done), [])
  assert.doesNotMatch(done, /data-reached/, 'already done at first is still')
  assert.match(compare(), /mc-compare-head/)
  assert.doesNotMatch(
    compare({ fields: reviewed.slice(1, 3) }),
    /mc-compare-head/,
    'no column head when every difference is inline',
  )
  const none = compare({ fields: reviewed.slice(1, 2) })
  assert.doesNotMatch(
    none,
    /role="radiogroup"|mc-compare-legend|mc-compare-progress/,
  )
  assert.match(
    none,
    /<h3[^>]*>1 field matches<\/h3><span class="mc-card-folded">Level</,
  )
  assert.match(none, /<span>Nothing differs</)
})

const surveys = Array.from({ length: 30 }, (_, i) => ({
  id: i,
  name: `Wave ${i + 1}`,
  year: 2000 + (i % 7),
  licence: i % 2 ? 'CC0' : 'CC BY',
}))
const table = (props) =>
  renderToString(
    h(ui.DataTable, {
      label: 'Surveys',
      rows: surveys,
      rowKey: (s) => s.id,
      columns: [
        { key: 'name', header: 'Name', sortable: true },
        { key: 'year', header: 'Year', sortable: true },
        { key: 'id', header: 'Id' },
        { key: 'licence', header: 'Licence', hidden: true },
      ],
      defaultPageSize: 10,
      ...props,
    }),
  )
const outsideTemplates = (html) =>
  html.replace(/<template>.*?<\/template>/gs, '')
/** The words a reader hears: an Odometer's rolling digits, hidden from
 *  assistive tech, left out. */
const said = (html) =>
  text(
    html.replace(
      /<span class="mc-odometer-row" aria-hidden="true">(?:<span class="mc-swap[^"]*"><span>[^<]*<\/span><\/span>)*<\/span>/g,
      '',
    ),
  )
const rowHeaders = (html) =>
  [...outsideTemplates(html).matchAll(/role="rowheader"[^>]*>([^<]*)</g)].map(
    (m) => m[1],
  )

test('a DataTable renders its first page as a named grid, sorted, with no script', () => {
  const html = table({
    defaultSort: { column: 'year', direction: 'descending' },
  })
  const grid = /<table [^>]*>/.exec(html)[0]
  for (const attribute of ['role="grid"', 'aria-label="Surveys"'])
    assert.ok(grid.includes(attribute), attribute)
  const header = (name) =>
    new RegExp(`<th [^>]*>${name}</th>`).exec(html)?.[0] ?? ''
  assert.ok(header('Year').includes('aria-sort="descending"'))
  assert.ok(header('Name').includes('aria-sort="none"'))
  assert.ok(header('Id'))
  assert.doesNotMatch(header('Id'), /aria-sort/)
  assert.doesNotMatch(html, />Licence</)
  // Years 2006 first, then 2005, each in the rows' given order.
  assert.deepEqual(rowHeaders(html), [
    'Wave 7',
    'Wave 14',
    'Wave 21',
    'Wave 28',
    'Wave 6',
    'Wave 13',
    'Wave 20',
    'Wave 27',
    'Wave 5',
    'Wave 12',
  ])
  assert.ok(said(html).includes('30 rows'))
  assert.ok(text(html).includes('1–10'))
  assert.doesNotMatch(html, /<script/)
  // The default count groups its numbers in the locale.
  const many = Array.from({ length: 1200 }, (_, i) => ({
    id: i,
    name: `Wave ${i + 1}`,
    year: 2000,
  }))
  assert.ok(said(table({ rows: many })).includes('1,200 rows'))
})

test('a DataTable labels its filter, above it, by filterLabel, else Filter rows, with no script', () => {
  const label = (html) => {
    const input = /<input[^>]* type="search"[^>]*>/.exec(html)?.[0] ?? ''
    const id = / id="([^"]+)"/.exec(input)?.[1]
    assert.ok(id)
    return new RegExp(`<label[^>]* for="${id}"[^>]*>([^<]*)</label>`).exec(
      html,
    )?.[1]
  }
  assert.equal(label(table()), 'Filter rows')
  assert.equal(label(table({ filterLabel: '' })), 'Filter rows')
  assert.equal(
    label(table({ filterLabel: 'Filter surveys' })),
    'Filter surveys',
  )
  assert.doesNotMatch(table(), /aria-label="Filter rows"/)
})

test('a DataTable with a default filter renders only the matching rows', () => {
  const html = table({ defaultFilter: 'wave 2' })
  assert.deepEqual(rowHeaders(html), [
    'Wave 2',
    'Wave 20',
    'Wave 21',
    'Wave 22',
    'Wave 23',
    'Wave 24',
    'Wave 25',
    'Wave 26',
    'Wave 27',
    'Wave 28',
  ])
  assert.ok(said(html).includes('11 of 30 rows'))
  assert.ok(text(html).includes('1–10'))
})

test('a DataTable sorts blank values last in either direction, keeping their order', () => {
  const rows = [
    { id: 1, v: '' },
    { id: 2, v: 'b' },
    { id: 3 },
    { id: 4, v: 'a' },
  ]
  for (const [direction, ids] of [
    ['ascending', ['4', '2', '1', '3']],
    ['descending', ['2', '4', '1', '3']],
  ])
    assert.deepEqual(
      rowHeaders(
        table({
          rows,
          columns: [
            { key: 'id', header: 'Id' },
            { key: 'v', header: 'V', sortable: true },
          ],
          defaultSort: { column: 'v', direction },
        }),
      ),
      ids,
      direction,
    )
})

test('a DataTable with no rows renders `empty`, and loading renders LoadingState in a busy table', () => {
  const empty = table({ rows: [], empty: h('b', null, 'No surveys yet.') })
  assert.match(outsideTemplates(empty), /<td[^>]*><b>No surveys yet.<\/b>/)
  assert.ok(said(empty).includes('0 rows'))
  const loading = table({ rows: [], loading: true })
  assert.match(loading, /^<div class="mc-data-table" aria-busy="true">/)
  assert.match(
    outsideTemplates(loading),
    /<td[^>]*><div class="mc-view-state mc-loading" data-state="loading">.*mc-loading-row/,
  )
  assert.doesNotMatch(text(outsideTemplates(loading)), /Wave/)
})

test('a DataTable with a default facet renders only the chosen values, and its header says it is filtered, with no script', () => {
  const html = table({
    columns: [
      { key: 'name', header: 'Name' },
      { key: 'year', header: 'Year', facet: true },
    ],
    defaultFacets: { year: ['2003'] },
  })
  assert.deepEqual(rowHeaders(html), [
    'Wave 4',
    'Wave 11',
    'Wave 18',
    'Wave 25',
  ])
  // The header is the name alone; the filter shows on the Filters button and
  // as a chip.
  assert.match(html, /<th [^>]*>Year<\/th>/)
  assert.match(
    html,
    /<span class="mc-data-table-badge mc-numeric" aria-hidden="true">1<\/span>/,
  )
  assert.match(text(html), /Year: 2003Remove/)
  assert.ok(said(html).includes('4 of 30 rows'))
})

test('a DataTable with a default text filter renders only the rows that contain it, ignoring case and accents', () => {
  const html = table({
    columns: [
      { key: 'name', header: 'Name', textFilter: true },
      { key: 'year', header: 'Year' },
    ],
    defaultTextFilters: { name: 'WAVE 3' },
  })
  assert.deepEqual(rowHeaders(html), ['Wave 3', 'Wave 30'])
  assert.match(text(html), /Name contains “WAVE 3”Remove/)
  assert.ok(said(html).includes('2 of 30 rows'))
})

test('a DataTable with a described column names its description in a hidden span, and shows it in a tooltip under its header, with no script', () => {
  const html = table({
    columns: [
      { key: 'name', header: 'Name' },
      {
        key: 'year',
        header: 'Year',
        description: 'When the survey ran.',
        sortable: true,
      },
    ],
  })
  const head = /<th [^>]*mc-data-table-described[^>]*>.*?<\/th>/.exec(html)?.[0]
  assert.ok(head)
  assert.match(
    head,
    /<span class="mc-data-table-tip mc-tooltip" aria-hidden="true">When the survey ran\.<\/span>/,
  )
  assert.match(html, /<span id="[^"]+" hidden="">When the survey ran\.<\/span>/)
  assert.match(html, /<th [^>]*>Name<\/th>/)
})

test('a DataTable with onOpen describes Enter in a hidden span, and without it renders none', () => {
  const html = table({ onOpen() {} })
  const id = /<table [^>]*aria-describedby="([^"]+)"/.exec(html)?.[1]
  assert.ok(id)
  assert.match(
    html,
    new RegExp(`<span id="${id}" hidden="">Enter opens a row\\.</span>`),
  )
  assert.doesNotMatch(table(), /Enter opens a row/)
  assert.match(
    table({ onOpen() {}, selectable: true }),
    /Enter opens a row while none is selected\./,
  )
})

test('a DataTable with selectable renders its selected rows, a select-all header and the count', () => {
  const html = table({ selectable: true, defaultSelected: [0, 2] })
  const grid = /<table [^>]*>/.exec(html)[0]
  assert.ok(grid.includes('aria-multiselectable="true"'))
  const rows = [...outsideTemplates(html).matchAll(/<tr [^>]*>/g)].map(
    (m) => m[0],
  )
  assert.equal(rows.filter((r) => r.includes('aria-selected="true"')).length, 2)
  assert.match(html, /aria-label="Select All"/i)
  assert.ok(said(html).includes('2 selected'))
  assert.ok(text(html).includes('Clear selection'))
})

test('a DataTable renders its default page, clamped to the last', () => {
  assert.equal(rowHeaders(table({ defaultPage: 1 }))[0], 'Wave 11')
  const last = table({ defaultPage: 9 })
  assert.equal(rowHeaders(last)[0], 'Wave 21')
  assert.ok(text(last).includes('21–30'))
})

test('a DataTable given total shows its rows as given, paged by the total', () => {
  const html = table({
    rows: surveys.slice(0, 10).reverse(),
    total: 30,
    defaultPage: 2,
    defaultSort: { column: 'year', direction: 'descending' },
    defaultFilter: 'zzz',
    columns: [
      { key: 'name', header: 'Name' },
      { key: 'year', header: 'Year', sortable: true, facet: ['2003'] },
    ],
    defaultFacets: { year: ['2003'] },
  })
  assert.equal(
    rowHeaders(html).join(),
    surveys
      .slice(0, 10)
      .reverse()
      .map((s) => s.name)
      .join(),
  )
  assert.ok(text(html).includes('21–30'))
  assert.ok(said(html).includes('30 rows'))
})

const chart = (props) =>
  renderToString(
    h(ui.ChartFrame, {
      label: 'Rates',
      height: 200,
      marks: ['North: 1', 'South: 2'],
      table: h(
        'table',
        null,
        h('tbody', null, h('tr', null, h('td', null, 'North'))),
      ),
      children: ({ width, height }) =>
        [0, 1].map((index) =>
          h(
            ui.ChartMark,
            {
              key: index,
              index,
              hit: { x: (index * width) / 2, y: 0, width: 4, height },
            },
            h(ui.PointMark, { x: (index * width) / 2 + 2, y: height / 2 }),
          ),
        ),
      ...props,
    }),
  )

test('a ChartFrame renders at initialWidth behind a viewBox, its plot inside the margin, its hint hidden and its table in a closed details, with no script', () => {
  const html = chart()
  const [frame, plot] = [...html.matchAll(/<svg [^>]*>/g)].map((m) => m[0])
  for (const attribute of [
    'role="group"',
    'aria-label="Rates"',
    'width="640"',
    'height="200"',
    'viewBox="0 0 640 200"',
  ])
    assert.ok(frame.includes(attribute), attribute)
  const hint = /aria-describedby="([^"]+)"/.exec(frame)[1]
  assert.match(
    html,
    new RegExp(`<desc id="${hint}">Arrow keys move between marks</desc>`),
  )
  for (const attribute of [
    'x="48"',
    'y="24"',
    'width="568"',
    'height="128"',
    'overflow="visible"',
  ])
    assert.ok(plot.includes(attribute), attribute)
  assert.match(
    html,
    /<details class="mc-chart-table"><summary class="mc-button mc-button-text"><svg[^>]*class="mc-icon mc-chart-table-chevron">.*?<\/svg>Show the data as a table<\/summary><table>/,
  )
  assert.match(
    html,
    /<p class="mc-chart-hint" aria-hidden="true">Arrow keys move between marks<\/p>/,
  )
  assert.doesNotMatch(html, /<script|mc-chart-callout|mc-chart-readout/)
  assert.match(html, /<figure class="mc-chart-frame" data-arrival="shown"/)
  assert.match(chart({ initialWidth: 320 }), /viewBox="0 0 320 200"/)
})

test('a ChartMark is named by its words, the first one the tab stop, and its hit area grows to 24px about its centre', () => {
  const marks = [...chart().matchAll(/<g [^>]*>(<rect [^>]*>)/g)]
  assert.deepEqual(
    marks.map(([g]) => [
      /aria-label="([^"]*)"/.exec(g)[1],
      /tabindex="(-?\d)"/.exec(g)[1],
      /role="img"/.test(g),
    ]),
    [
      ['North: 1', '0', true],
      ['South: 2', '-1', true],
    ],
  )
  const [, rect] = marks[1]
  for (const attribute of ['x="274"', 'y="0"', 'width="24"', 'height="128"'])
    assert.ok(rect.includes(attribute), attribute)
})

test('an edge Dialog renders nothing on the server closed, and open a named non-modal panel against its side with its header, body and footer', () => {
  for (const side of ['start', 'end'])
    for (const naming of [{ title: 'Person' }, { label: 'Person' }]) {
      assert.equal(
        renderToString(
          h(ui.Dialog, { open: false, onClose() {}, side, ...naming }, 'Body'),
        ),
        '',
      )
      const html = renderToString(
        h(
          ui.Dialog,
          {
            open: true,
            onClose() {},
            side,
            footer: h('p', null, 'Foot'),
            ...naming,
          },
          'Body',
        ),
      )
      assert.match(html, /^<section role="dialog" /)
      assert.match(
        html,
        new RegExp(`class="mc-drawer mc-drawer-${side} mc-dialog-medium"`),
      )
      assert.doesNotMatch(html, /aria-modal/)
      assert.match(
        html,
        /mc-dialog-body">Body<\/div><div class="mc-dialog-footer"><p>Foot<\/p>/,
      )
    }
})

test('a ToastProvider renders its children alone on the server, and useToast outside one throws naming it', () => {
  assert.equal(
    renderToString(h(ui.ToastProvider, null, h('p', null, 'The app'))),
    '<p>The app</p>',
  )
  const Raise = () => {
    ui.useToast()
    return null
  }
  assert.throws(() => renderToString(h(Raise)), /ToastProvider/)
})

test('a SplitView renders two named regions at its default share, the divider between them, with no script', () => {
  const html = renderToString(
    h(ui.SplitView, {
      start: 'Task',
      end: 'Paper',
      startLabel: 'The task',
      endLabel: 'The paper',
      storageKey: 'split',
      defaultShare: 0.9,
    }),
  )
  const id = /<section id="([^"]+)" aria-label="The task"/.exec(html)?.[1]
  assert.ok(id)
  assert.doesNotMatch(html, / style=/)
  const separator = /<div role="separator"[^>]*>/.exec(html)?.[0] ?? ''
  for (const attribute of [
    'aria-orientation="vertical"',
    'aria-label="The task"',
    `aria-controls="${id}"`,
    'aria-valuenow="75"',
    'aria-valuemin="30"',
    'aria-valuemax="75"',
    'tabindex="0"',
  ])
    assert.ok(separator.includes(attribute), attribute)
  assert.match(
    html,
    /<section [^>]*aria-label="The paper"[^>]*>Paper<\/section>/,
  )
  assert.doesNotMatch(html, /<script/)
})

test('a StickyBar renders its children in a top or bottom bar on the server, with no script', () => {
  for (const side of [undefined, 'top', 'bottom']) {
    const html = renderToString(
      h(ui.StickyBar, { side, className: 'mine' }, h('a', null, 'Next')),
    )
    assert.match(
      html,
      new RegExp(
        `^(<span class="mc-sticky-bar-sentinel" aria-hidden="true"></span>)?<div class="mc-sticky-bar mc-sticky-bar-${side ?? 'top'} mine"><a>Next</a></div>(<span class="mc-sticky-bar-sentinel" aria-hidden="true"></span>)?$`,
      ),
    )
  }
})

test('a browser global read outside React Aria, or not as a probe, still throws', async () => {
  assert.throws(() => renderToString(h(() => typeof window)), /window read/)
  const dir = join(mkdtempSync(join(tmpdir(), 'mc guard-')), 'node_modules')
  for (const pkg of ['react-aria', '@internationalized/x']) {
    mkdirSync(join(dir, pkg), { recursive: true })
    const file = join(dir, pkg, 'reads.mjs')
    writeFileSync(
      file,
      'export const probe = () => typeof window\nexport const plain = () => window\n',
    )
    const { probe, plain } = await import(pathToFileURL(file))
    assert.equal(probe(), 'undefined', pkg)
    assert.throws(plain, /window read/, pkg)
  }
})

test('DisplayControls renders its button, and no panel until it opens', () => {
  const html = renderToString(h(ui.DisplayControls))
  assert.match(
    html,
    /<button[^>]*aria-expanded="false"[^>]*aria-label="Display"/,
  )
  assert.match(html, /<svg[^>]*aria-hidden="true"/)
  assert.match(html, /aria-haspopup="dialog"/)
  assert.doesNotMatch(html, /<input|Stop animations/)
})

test('DisplayChoices renders the theme and motion in flow, with no float', () => {
  const html = renderToString(h(ui.DisplayChoices))
  assert.match(html, /^<div class="mc-display-choices">/)
  assert.match(html, /<input[^>]*checked=""[^>]*value="system"/)
  assert.match(html, /<input[^>]*checked=""[^>]*value="full"/)
  assert.match(html, />Reduced</)
  assert.ok(!html.includes('mc-float'))
})

test('the head script puts the stored display choices on the root and never throws', () => {
  const run = (storage, reduce = false) => {
    const classes = new Set()
    new Function('localStorage', 'document', 'matchMedia', ui.displayScript)(
      storage,
      {
        documentElement: { classList: { add: (c) => classes.add(c) } },
        addEventListener: () => {},
      },
      () => ({ matches: reduce }),
    )
    return [...classes]
  }
  const stored = (values) => ({ getItem: (k) => values[k] ?? null })
  assert.deepEqual(run(stored({ 'mc-theme': 'dark' })), ['dark'])
  assert.deepEqual(run(stored({ 'mc-motion': 'still' })), ['still'])
  assert.deepEqual(run(stored({}), true), ['still'])
  assert.deepEqual(run(stored({ 'mc-motion': 'full' }), true), ['full'])
  assert.deepEqual(run(stored({ 'mc-theme': 'nonsense' })), [])
  assert.deepEqual(run(stored({ 'mc-rail': 'collapsed' })), [
    'mc-rail-collapsed',
  ])
  assert.deepEqual(
    run(
      {
        getItem: () => {
          throw new Error('blocked')
        },
      },
      true,
    ),
    ['still'],
  )
})

test('the morph is the mark at 0 and the arrow at 1', () => {
  const { BARS, ARROW, barAt } = ui
  assert.deepEqual(barAt(2, 0), BARS[2])
  assert.deepEqual(barAt(2, 1), ARROW.shaft)
  assert.deepEqual(barAt(1, 1), ARROW.headUp)
  assert.deepEqual(barAt(4, 1), ARROW.headDown)
})

test('the geometry matches the reserved marks', () => {
  const mark = [
    ...read('../packages/library-ui/marks/mark.svg').matchAll(
      /d="[Mm]\s*([\d.]+),([\d.]+)[^"]*?\bh\s*([\d.]+)/g,
    ),
  ]
  assert.equal(mark.length, ui.BAR_RECTS.length)
  mark.forEach(([, x, y, w], i) => {
    const bar = ui.BAR_RECTS[i]
    assert.ok(Math.abs(bar.x - x) < 0.01)
    assert.ok(Math.abs(bar.y + ui.CAP_RADIUS - y) < 0.01)
    assert.ok(Math.abs(bar.w - (Number(w) + ui.STROKE_WIDTH)) < 0.01)
  })
  const lines = [
    ...read('../packages/library-ui/marks/arrow.svg').matchAll(
      /<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/g,
    ),
  ]
  assert.equal(lines.length, ui.ARROW_SEGMENTS.length)
  lines.forEach((line, i) => {
    const s = ui.ARROW_SEGMENTS[i]
    const want = [s.x1, s.y1, s.x2, s.y2]
    line.slice(1).forEach((v, j) => assert.ok(Math.abs(v - want[j]) < 0.01))
  })
})

test('the lockup spacing places the mark as the lockup draws it', () => {
  assert.equal(ui.LOCKUP_VIEWBOX, '0 0 159 23')
  const [, , mw, mh] = ui.MARK_VIEWBOX.split(' ').map(Number)
  const box = ui.LOCKUP_MARK_BOX
  assert.ok(Math.abs(box.width / box.height - mw / mh) < 0.01)
  const scale = box.width / mw
  const file = read('../packages/library-ui/marks/wordmark-lockup.svg')
  const bars = [...file.matchAll(/<path d="M([\d.]+) ([\d.]+)/g)].slice(0, 6)
  assert.equal(bars.length, ui.BAR_RECTS.length)
  bars.forEach(([, x, y], i) => {
    const bar = ui.BAR_RECTS[i]
    assert.ok(Math.abs(box.x + bar.x * scale - x) < 0.05)
    assert.ok(Math.abs(box.y + (bar.y + ui.CAP_RADIUS) * scale - y) < 0.05)
  })
})

test('the lockup draws the reserved outlines', () => {
  const html = renderToString(h(ui.MetaCensusLockup))
  const file = read('../packages/library-ui/marks/wordmark-lockup.svg')
  const ds = [...file.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1])
  assert.equal(ds.length, 16)
  for (const d of ds) assert.ok(html.includes(`d="${d}"`))
})

test('the wordmark draws the lockup letters without the bars', () => {
  const html = renderToString(h(ui.MetaCensusWordmark))
  const lockup = read('../packages/library-ui/marks/wordmark-lockup.svg')
  const letters = [...lockup.matchAll(/<path d="([^"]+)"/g)]
    .map((m) => m[1])
    .slice(ui.BAR_RECTS.length)
  assert.equal(letters.length, 10)
  assert.equal((html.match(/<path /g) ?? []).length, letters.length)
  for (const d of letters) assert.ok(html.includes(`d="${d}"`))
  assert.ok(!html.includes('<rect'))
  const file = read('../packages/library-ui/marks/wordmark.svg')
  const filed = [...file.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1])
  assert.deepEqual(filed, letters)
  const [x, , w, h2] = ui.WORDMARK_VIEWBOX.split(' ').map(Number)
  const [lx, , lw, lh] = ui.LOCKUP_VIEWBOX.split(' ').map(Number)
  assert.equal(h2, lh)
  assert.equal(x + w, lx + lw)
  assert.ok(html.includes(`viewBox="${ui.WORDMARK_VIEWBOX}"`))
  assert.ok(file.includes(`viewBox="${ui.WORDMARK_VIEWBOX}"`))
  assert.ok(!html.includes('Gradient'))
})

test('the ceremonial mark and the diamond draw their reserved files', () => {
  const file = read('../packages/library-ui/marks/ceremonial.svg')
  const viewBox = file.match(/viewBox="([^"]+)"/)[1]
  const [diamond, ...bars] = [...file.matchAll(/\sd="([^"]+)"/g)].map(
    (m) => m[1],
  )
  const transform = file.match(/<path[^>]*transform="([^"]+)"/)[1]
  const offset = file.match(/<g [^>]*transform="([^"]+)"/)[1]
  const mark = read('../packages/library-ui/marks/mark.svg')
  assert.deepEqual(
    bars,
    [...mark.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]),
  )

  const ceremonial = renderToString(h(ui.MetaCensusCeremonialMark))
  assert.ok(ceremonial.includes(`viewBox="${viewBox}"`))
  assert.ok(ceremonial.includes(`d="${diamond}"`))
  assert.ok(ceremonial.includes(`transform="${transform}"`))
  assert.ok(ceremonial.includes(`transform="${offset}"`))
  assert.equal((ceremonial.match(/<rect /g) ?? []).length, ui.BAR_RECTS.length)

  const alone = read('../packages/library-ui/marks/diamond.svg')
  assert.ok(alone.includes(`viewBox="${viewBox}"`))
  assert.deepEqual(
    [...alone.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]),
    [diamond],
  )
  const html = renderToString(h(ui.MetaCensusDiamond))
  assert.ok(html.includes(`viewBox="${viewBox}"`))
  assert.ok(html.includes(`d="${diamond}"`))
  assert.ok(html.includes('aria-hidden="true"'))
  assert.ok(!html.includes('<rect'))
})

test('styles.css prefixes every class and scopes nothing to a site', () => {
  const css = read('../packages/library-ui/src/css/styles.css')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{[^{}]*\}/g, '{}')
  const classes = css.match(/\.[a-z][\w-]*/g) ?? []
  assert.ok(classes.length > 0)
  // `.dark` and `.light` are tokens.css's scheme overrides, read as it reads
  // them; `.still` and `.full` are displayScript's motion choice.
  for (const c of classes) assert.match(c, /^\.(mc-|dark$|light$|still$|full$)/)
  assert.doesNotMatch(css, /marketing-site/)
})

test('every :hover rule in styles.css applies only where a pointer hovers', () => {
  const css = styles.replace(/\/\*[\s\S]*?\*\//g, '')
  const open = []
  const loose = []
  let from = 0
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      const prelude = css.slice(from, i).trim()
      if (prelude.includes(':hover') && !prelude.startsWith('@'))
        if (!open.some((p) => p.includes('(hover: hover) and (pointer: fine)')))
          loose.push(prelude)
      open.push(prelude)
      from = i + 1
    } else if (css[i] === '}') {
      open.pop()
      from = i + 1
    } else if (css[i] === ';') from = i + 1
  }
  assert.ok(styles.includes(':hover'))
  assert.deepEqual(loose, [])
})

test('no :hover rule lights a disabled control', () => {
  const css = styles.replace(/\/\*[\s\S]*?\*\//g, '')
  const lit = [
    ...css.matchAll(
      /(\.mc-(?:button(?:-(?:primary|secondary|text|inverse))?|icon-button|pill|segment|chip-remove|search-clear|value-control-trigger)(?![\w-])[^{},()]*:hover[^{},]*)[,{]/g,
    ),
  ]
    .map(([, selector]) => selector.trim())
    .filter(
      (selector) =>
        !/:not\([^)]*(?::disabled|aria-disabled|data-disabled)/.test(selector),
    )
  assert.deepEqual(lit, [])
})

/** Every rule of styles.css holding declarations: its selector, the at-rules
 *  around it, and its declarations, each as `property: value`. */
const rules = () => {
  const css = styles.replace(/\/\*[\s\S]*?\*\//g, '')
  const open = []
  const found = []
  let from = 0
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      open.push(css.slice(from, i).replace(/\s+/g, ' ').trim())
      from = i + 1
    } else if (css[i] === '}') {
      const body = css.slice(from, i).trim()
      const selector = open.pop()
      if (body && !selector.startsWith('@'))
        found.push({
          selector,
          within: open.filter((p) => p.startsWith('@')),
          declarations: body
            .split(';')
            .map((d) => d.replace(/\s+/g, ' ').trim())
            .filter(Boolean),
        })
      from = i + 1
    }
  }
  return found
}

test('one rule draws every focus ring from the focus tokens, and the rest only move it inset or drop it', () => {
  const ring = 'outline: var(--mc-focus-width) solid var(--mc-focus-color)'
  const all = rules()
  const drawn = all.filter((r) => r.declarations.includes(ring))
  assert.equal(drawn.length, 1)
  assert.ok(
    drawn[0].declarations.includes('outline-offset: var(--mc-focus-offset)'),
  )
  for (const { selector, declarations } of all)
    for (const d of declarations)
      if (/^outline(?:-color)?:/.test(d))
        assert.doesNotMatch(d, /--mc-ink-accent/, selector)
  const focused = all.filter(
    (r) =>
      r !== drawn[0] &&
      !r.within.some((at) => at.includes('forced-colors')) &&
      /:focus|\[data-focus|:target/.test(r.selector),
  )
  assert.ok(focused.length > 0)
  for (const { selector, declarations } of focused)
    for (const d of declarations) {
      if (/^outline:/.test(d)) assert.equal(d, 'outline: none', selector)
      if (/^outline-offset:/.test(d))
        assert.match(
          d,
          /^outline-offset: (?:var\(--mc-focus-inset\)|1px)$/,
          selector,
        )
    }
  assert.match(
    tokens,
    /--mc-focus-inset: calc\(-1 \* var\(--mc-focus-offset\)\);/,
  )
})

test('the tap flash goes on exactly the controls the Press section draws a press on for every pointer', () => {
  let press = section('Press.').replace(/\/\*[\s\S]*?\*\//g, '')
  // A press drawn under a fine pointer alone leaves a tap the flash.
  const fine = '@media (hover: hover) and (pointer: fine) {'
  for (let at = press.indexOf(fine); at >= 0; at = press.indexOf(fine)) {
    let depth = 0
    let end = at + fine.length - 1
    for (; end < press.length; end++) {
      if (press[end] === '{') depth++
      if (press[end] === '}' && --depth === 0) break
    }
    press = press.slice(0, at) + press.slice(end + 1)
  }
  // Each subject of an `:active` or `[data-pressed]`: the selector or the
  // `:is()` list before it, after any `:root`, each item cut to its class
  // and any descendant.
  const pressed = new Set()
  for (const m of press.matchAll(/:active|\[data-pressed\]/g)) {
    const end = m.index
    if (press[end - 1] === ')') {
      let depth = 0
      let start = end - 1
      for (; start >= 0; start--) {
        if (press[start] === ')') depth++
        if (press[start] === '(' && --depth === 0) break
      }
      const list = press.slice(start + 1, end - 1)
      let level = 0
      let item = ''
      for (const c of `${list},`) {
        if (c === '(') level++
        if (c === ')') level--
        if (c === ',' && level === 0) {
          pressed.add(
            item
              .replace(/:not\(.*\)|\[[^\]]*\]/g, '')
              .replace(/\s+/g, ' ')
              .trim(),
          )
          item = ''
        } else item += c
      }
    } else {
      const subject = /[,{}]\s*(?::root\s+)?([^,{}]*)$/.exec(
        press.slice(0, end),
      )
      assert.ok(subject?.[1].startsWith('.mc-'), press.slice(end - 40, end))
      pressed.add(subject[1].replace(/\s+/g, ' '))
    }
  }
  const flash = rules().find(
    (r) =>
      r.declarations.length === 1 &&
      r.declarations[0] === '-webkit-tap-highlight-color: transparent' &&
      r.selector.includes('.mc-button'),
  )
  assert.ok(flash)
  const listed = /^:where\((.*)\)$/
    .exec(flash.selector)[1]
    .split(',')
    .map((s) => s.trim())
  assert.deepEqual([...new Set(listed)].sort(), [...pressed].sort())
})

test('styles.css is one `@layer mc` block', () => {
  const css = read('../packages/library-ui/src/css/styles.css').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  )
  // Every top-level statement, cut at depth 0: a rule outside the layer
  // would beat any layered utility whatever its specificity.
  const top = []
  let depth = 0
  let start = 0
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') depth++
    if (css[i] === '}' && --depth === 0) {
      top.push(css.slice(start, i + 1).trim())
      start = i + 1
    }
  }
  assert.equal(depth, 0)
  assert.equal(css.slice(start).trim(), '')
  assert.equal(top.length, 1)
  assert.match(top[0], /^@layer mc \{/)
})

test('each transition and animation reads the motion tokens; a loop keeps its own, and a visibility step is instant', () => {
  const timed = [
    ...styles.matchAll(/\n {4}(?:transition|animation):([^;]*\d+m?s[^;]*);/g),
  ].map((m) => m[1].replace(/\s+/g, ' ').trim())
  assert.deepEqual(timed, [
    'mc-tab-run 1.5s ease-in-out infinite',
    'mc-turn 1s linear infinite',
    'mc-turn 1s linear infinite, mc-appear calc(var(--mc-duration-enter) * var(--mc-pace)) var(--mc-ease-out) var(--mc-delay-wait) backwards',
    'mc-turn 1s linear infinite',
    'mc-chat-rise 1.2s ease-in-out infinite',
  ])
  for (const name of [
    '--mc-ease-out',
    '--mc-ease-in-out',
    '--mc-duration-press',
    '--mc-duration-enter',
    '--mc-duration-exit',
    '--mc-duration-move',
    '--mc-delay-wait',
    '--mc-stagger-step',
    '--mc-grow-from',
    '--mc-rise',
    '--mc-lift-scale',
    '--mc-swap-blur',
    '--mc-move',
    '--mc-pace',
  ])
    assert.match(tokens, new RegExp(`${name}: [^;]+;`))
})

/** The rules of styles.css from the comment opening `title` to the next
 *  section's. */
const section = (title) => {
  const start = styles.indexOf(`  /* ${title}`)
  assert.ok(start > 0, title)
  const next = styles.slice(start + 1).search(/\n\n {2}\/\* [A-Z]/)
  return styles.slice(start, start + 1 + next)
}

test('the Motion section times every animation by --mc-pace and moves only by --mc-move', () => {
  const motion = [
    'Motion:',
    'Grow:',
    'Rise:',
    'Lift:',
    'Reveal, and Stagger',
    'Stagger:',
    'Swap:',
    'Odometer:',
  ]
    .map(section)
    .join('\n')
  for (const duration of motion.matchAll(/var\(--mc-duration-\w+\)/g))
    assert.match(
      motion.slice(duration.index - 5, duration.index + 50),
      /^calc\(var\(--mc-duration-\w+\) \* var\(--mc-pace\)\)/,
    )
  for (const move of motion.matchAll(/(?:translate|scale|filter): ([^;]+);/g))
    assert.match(move[1], /--mc-move|^none$/, move[0])
})

test('a primary Button fills Purple and a danger Button Garnet, in light', () => {
  const tokens = read('../packages/library-ui/src/css/tokens.css')
  const styles = read('../packages/library-ui/src/css/styles.css')
  // Follows `var(--x)` chains, and a `light-dark()`'s light branch, to a hex colour.
  const resolve = (value) => {
    const ref = /^(?:light-dark\(\s*)?var\((--[\w-]+)\)/.exec(value)
    if (!ref) return value
    return resolve(new RegExp(`${ref[1]}:\\s*([^;]+?);`).exec(tokens)[1])
  }
  const background = (variant) => {
    const rule = new RegExp(`\\.mc-button-${variant} \\{([^}]*)\\}`).exec(
      styles,
    )
    return resolve(/background:\s*([^;]+);/.exec(rule[1])[1]).toUpperCase()
  }
  const html = renderToString(
    h(
      'div',
      null,
      h(ui.Button, null, 'P'),
      h(ui.Button, { danger: true }, 'D'),
    ),
  )
  assert.ok(html.includes('mc-button-primary mc-button-danger'))
  assert.equal(background('primary'), '#3B0E75')
  assert.equal(background('primary\\.mc-button-danger'), '#91042A')
})

test('theme.css builds bg-mc-card under Tailwind 4, with and without a modifier', async () => {
  const tw = await compile(
    `${read('../packages/library-ui/src/css/theme.css')}\n@tailwind utilities;`,
  )
  const css = tw.build(['bg-mc-card', 'bg-mc-card/50'])
  assert.ok(css.includes('background-color: var(--mc-card)'))
  assert.ok(
    css.includes('color-mix(in oklab, var(--mc-card) 50%, transparent)'),
  )
})

test('styles.css wraps the Header and keeps control labels on one line', () => {
  const declares = (selector, declaration) =>
    new RegExp(`\\n  \\.${selector} \\{[^}]*${declaration}`).test(styles)
  assert.ok(declares('mc-header', 'flex-wrap: wrap'))
  assert.ok(declares('mc-header-actions', 'flex-wrap: wrap'))
  assert.ok(declares('mc-button', 'white-space: nowrap'))
})

test('theme.css names the type scale, the leadings and the curves for Tailwind', () => {
  const theme = read('../packages/library-ui/src/css/theme.css')
  const names = {
    text: ['xs', 'sm', 'base', 'lg', 'xl'],
    leading: ['body', 'heading'],
    ease: ['out', 'in-out'],
  }
  for (const [kind, steps] of Object.entries(names))
    for (const step of steps) {
      const token = `--mc-${kind}-${step}`
      assert.match(tokens, new RegExp(`${token}: [^;]+;`))
      assert.ok(
        theme.includes(`--${kind}-mc-${step}: var(${token});`),
        `theme.css has no --${kind}-mc-${step}`,
      )
    }
})

test('every role in tokens.css has a Tailwind colour in theme.css', () => {
  const roles = [
    ...read('../packages/library-ui/src/css/tokens.css')
      .split('/* Roles. */')[1]
      .split('/* Type')[0]
      .matchAll(/^ {2}--mc-([\w-]+):/gm),
  ].map((m) => m[1])
  const theme = read('../packages/library-ui/src/css/theme.css')
  assert.ok(roles.length > 0)
  for (const role of roles) {
    assert.ok(
      theme.includes(`--color-mc-${role}: var(--mc-${role});`),
      `theme.css maps no colour for --mc-${role}`,
    )
  }
})

const tokens = read('../packages/library-ui/src/css/tokens.css')
const styles = read('../packages/library-ui/src/css/styles.css')

test('styles.css reads roles, never a palette variable', () => {
  const palette = new Set(
    [
      ...tokens
        .split('/* Roles. */')[0]
        .split('/* Motion switches')[0]
        .matchAll(/(--mc-[\w-]+):/g),
    ].map((m) => m[1]),
  )
  const reads = [
    ...styles.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/var\((--mc-[\w-]+)/g),
  ].map((m) => m[1])
  assert.ok(palette.size > 0)
  assert.deepEqual(
    reads.filter((name) => palette.has(name)),
    [],
  )
})

const split = (args) => {
  const parts = []
  let depth = 0
  let from = 0
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '(') depth++
    if (args[i] === ')') depth--
    if (args[i] === ',' && depth === 0) {
      parts.push(args.slice(from, i).trim())
      from = i + 1
    }
  }
  return [...parts, args.slice(from).trim()]
}
const resolve = (value, dark = false) => {
  const v = value.trim()
  const ref = /^var\((--[\w-]+)\)$/.exec(v)
  if (ref) {
    const def = new RegExp(`${ref[1]}:\\s*([^;]+?);`).exec(tokens)[1]
    return resolve(def, dark)
  }
  const fn = /^([\w-]+)\(([\s\S]*)\)$/.exec(v)
  if (!fn) return v
  if (fn[1] === 'oklch') {
    const colour = paints(v)
    assert.equal(colour[3], 1, `${v} is translucent, which a hex cannot carry`)
    return hex(colour)
  }
  const args = split(fn[2])
  if (fn[1] === 'light-dark') return resolve(args[dark ? 1 : 0], dark)
  if (fn[1] === 'color-mix') {
    const [x, px] = args[1].split(/\s+(?=[\d.]+%$)/)
    // `#fff` mixes as `#ffffff`.
    const colours = [x, args[2].split(/\s+/)[0]]
      .map((c) => resolve(c, dark))
      .map((c) => c.replace(/^#(\w)(\w)(\w)$/, '#$1$1$2$2$3$3'))
    const w = parseFloat(px) / 100
    const channel = (i) =>
      Math.round(
        parseInt(colours[0].slice(i, i + 2), 16) * w +
          parseInt(colours[1].slice(i, i + 2), 16) * (1 - w),
      )
        .toString(16)
        .padStart(2, '0')
    return `#${channel(1)}${channel(3)}${channel(5)}`
  }
  throw new Error(`cannot resolve ${v}`)
}
const luminance = (short) => {
  const hex =
    short.length === 4
      ? `#${[...short.slice(1)].map((c) => c + c).join('')}`
      : short
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

test('auto marks read --mc-mark-auto, purple on light and lavender on dark, and draw no filter or animation', () => {
  assert.match(styles, /\.mc-fill-auto \{\s*fill: var\(--mc-mark-auto\);/)
  assert.match(styles, /\.mc-stroke-auto \{\s*stroke: var\(--mc-mark-auto\);/)
  assert.doesNotMatch(styles, /mc-(mark-)?halo/)
  assert.equal(resolve('var(--mc-mark-auto)'), '#3b0e75')
  assert.equal(resolve('var(--mc-mark-auto)', true), '#d0b5e6')
  for (const dark of [false, true])
    for (const ground of ['ground', 'card', 'surface']) {
      assert.ok(
        contrast(
          resolve('var(--mc-mark-auto)', dark),
          resolve(`var(--mc-${ground})`, dark),
        ) >= 4.5,
        `${ground} ${dark ? 'dark' : 'light'}`,
      )
    }
  for (const mark of [
    ui.MetaCensusMark,
    ui.MetaCensusCeremonialMark,
    ui.MetaCensusDiamond,
    ui.MetaCensusLockup,
    ui.MetaCensusWordmark,
  ])
    assert.doesNotMatch(renderToString(h(mark)), /<filter|<use|<animate/)
})

test('buttons read the on-fill ink, which holds 4.5:1 on every fill it covers, in light and dark', () => {
  const rule = (selector) =>
    new RegExp(`${selector} \\{([^}]*)\\}`).exec(styles)[1]
  assert.equal(
    /color:\s*([^;]+);/.exec(rule('\\.mc-button-primary'))[1],
    'var(--mc-ink-on-fill)',
  )
  // The danger solid keeps the primary's ink.
  assert.doesNotMatch(
    rule('\\.mc-button-primary\\.mc-button-danger'),
    /(^|[^-])color:/,
  )
  for (const dark of [false, true]) {
    const ink = resolve('var(--mc-ink-on-fill)', dark)
    for (const fill of ['fill-solid', 'action', 'action-risk', 'fill-check']) {
      const mode = `${fill} ${dark ? 'dark' : 'light'}`
      assert.ok(contrast(ink, resolve(`var(--mc-${fill})`, dark)) >= 4.5, mode)
    }
  }
})

test('dark lifts each action fill off the ground, 3:1 or more', () => {
  const ground = resolve('var(--mc-ground)', true)
  for (const fill of ['fill-solid', 'action', 'action-risk', 'fill-check'])
    assert.ok(contrast(resolve(`var(--mc-${fill})`, true), ground) >= 3, fill)
})

test('a Chip draws a remove button only given onRemove, named by its verb and the Chip’s text', () => {
  const plain = renderToString(h(ui.Chip, null, 'warfarin'))
  assert.doesNotMatch(plain, /button/)
  const markup = renderToString(
    h(ui.Chip, { onRemove() {}, removeLabel: 'Remove term' }, 'warfarin'),
  )
  const [, verb, label] = /aria-labelledby="(\S+) (\S+)"/.exec(markup) ?? []
  assert.ok(verb && label, markup)
  assert.match(markup, new RegExp(`<span id="${label}">warfarin</span>`))
  assert.match(
    markup,
    new RegExp(`<span id="${verb}" hidden="">Remove term</span>`),
  )
  assert.match(markup, /<button type="button" class="mc-chip-remove"/)
  assert.match(renderToString(h(ui.Chip, { onRemove() {} }, 'a')), />Remove</)
})

test('each Chip family reads its tint pair, 4.5:1 in light and dark', () => {
  for (const family of ['purple', 'grey', 'red', 'blue']) {
    const rule = new RegExp(`\\.mc-chip-${family} \\{([^}]*)\\}`).exec(
      styles,
    )[1]
    const fill = /background:\s*([^;]+);/.exec(rule)[1]
    const ink = /(?<![-\w])color:\s*([^;]+);/.exec(rule)[1]
    assert.equal(fill, `var(--mc-tint-${family}-fill)`)
    assert.equal(ink, `var(--mc-tint-${family}-ink)`)
    for (const dark of [false, true]) {
      assert.ok(
        contrast(resolve(ink, dark), resolve(fill, dark)) >= 4.5,
        `${family} ${dark ? 'dark' : 'light'}`,
      )
    }
  }
})

test('each StatusChip tone reads only its own --mc-tone roles, and its glyph is hidden from a reader', () => {
  for (const tone of [
    'positive',
    'progress',
    'caution',
    'problem',
    'neutral',
  ]) {
    const rule = new RegExp(`\\.mc-status-chip-${tone} \\{([^}]*)\\}`).exec(
      styles,
    )[1]
    assert.deepEqual(
      [...rule.matchAll(/:\s*([^;]+);/g)].map((m) => m[1]),
      [`var(--mc-tone-${tone}-fill)`, `var(--mc-tone-${tone}-ink)`],
      tone,
    )
    const markup = renderToString(h(ui.StatusChip, { tone }, 'Said in words'))
    assert.match(markup, /^<span class="mc-status-chip mc-status-chip-/)
    assert.match(markup, /<svg [^>]*aria-hidden="true"/)
    assert.equal(
      markup.replace(/<svg.*<\/svg>/, '').replace(/<[^>]+>/g, ''),
      'Said in words',
    )
  }
})

test('each tone role holds its ink 4.5:1 on its fill and on --mc-card, in light and dark', () => {
  const pairs = {
    positive: 'purple',
    progress: 'blue',
    caution: 'gold',
    problem: 'red',
    neutral: 'grey',
  }
  for (const [tone, family] of Object.entries(pairs)) {
    assert.match(
      tokens,
      new RegExp(
        `--mc-tone-${tone}-fill:\\s*var\\(--mc-tint-${family}-fill\\);`,
      ),
    )
    assert.match(
      tokens,
      new RegExp(`--mc-tone-${tone}-ink:\\s*var\\(--mc-tint-${family}-ink\\);`),
    )
    for (const dark of [false, true]) {
      const fill = resolve(`var(--mc-tone-${tone}-fill)`, dark)
      const ink = resolve(`var(--mc-tone-${tone}-ink)`, dark)
      const card = resolve('var(--mc-card)', dark)
      const mode = `${tone} ${dark ? 'dark' : 'light'}`
      assert.ok(contrast(ink, fill) >= 4.5, `${mode} on fill`)
      assert.ok(contrast(ink, card) >= 4.5, `${mode} on card`)
    }
  }
})

test('the red fills and the ink on them share one hue in light', () => {
  const hue = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    return (Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) / Math.PI
  }
  const ink = hue(resolve('var(--mc-tint-red-ink)'))
  for (const fill of ['tint-red-fill', 'alert-fill']) {
    const apart = Math.abs(hue(resolve(`var(--mc-${fill})`)) - ink)
    assert.ok(Math.min(apart, 360 - apart) < 3, fill)
  }
})

test('each Notice tone reads its tint pair, 4.5:1 in light and dark', () => {
  for (const [tone, pair] of [
    ['info', 'tint-blue'],
    ['positive', 'tone-positive'],
    ['caution', 'tone-caution'],
    ['problem', 'tone-problem'],
  ]) {
    const rule = new RegExp(`\\.mc-notice-${tone} \\{([^}]*)\\}`).exec(
      styles,
    )[1]
    const fill = /--mc-notice-fill:\s*([^;]+);/.exec(rule)[1]
    const ink = /--mc-notice-ink:\s*([^;]+);/.exec(rule)[1]
    assert.equal(fill, `var(--mc-${pair}-fill)`, tone)
    assert.equal(ink, `var(--mc-${pair}-ink)`, tone)
    for (const dark of [false, true]) {
      assert.ok(
        contrast(resolve(ink, dark), resolve(fill, dark)) >= 4.5,
        `${tone} ${dark ? 'dark' : 'light'}`,
      )
    }
  }
})

test("the rail's current section reads the purple tint fill and the accent ink, 4.5:1 in light and dark", () => {
  const rule = /\.mc-rail-links a\[aria-current='page'\] \{([^}]*)\}/.exec(
    styles,
  )[1]
  const fill = /background:\s*([^;]+);/.exec(rule)[1]
  const ink = /(?<![-\w])color:\s*([^;]+);/.exec(rule)[1]
  assert.equal(fill, 'var(--mc-tint-purple-fill)')
  assert.equal(ink, 'var(--mc-ink-accent)')
  for (const dark of [false, true]) {
    assert.ok(
      contrast(resolve(ink, dark), resolve(fill, dark)) >= 4.5,
      dark ? 'dark' : 'light',
    )
  }
})

test('a control borders with --mc-line-input, 3:1 on the ground, the card and the surface in light and dark', () => {
  const rule = /\.mc-control \{([^}]*)\}/.exec(styles)[1]
  assert.equal(
    /border:\s*1px solid ([^;]+);/.exec(rule)[1],
    'var(--mc-line-input)',
  )
  for (const dark of [false, true]) {
    const line = resolve('var(--mc-line-input)', dark)
    for (const ground of ['ground', 'card', 'surface']) {
      const on = resolve(`var(--mc-${ground})`, dark)
      assert.ok(contrast(line, on) >= 3, `${ground} ${dark ? 'dark' : 'light'}`)
    }
  }
})

test("a SearchInput's clear button draws in --mc-ink-secondary, 3:1 on --mc-card in light and dark", () => {
  const rule = /\.mc-search-clear \{([^}]*)\}/.exec(styles)[1]
  const ink = /(?<![-\w])color:\s*([^;]+);/.exec(rule)[1]
  assert.equal(ink, 'var(--mc-ink-secondary)')
  for (const dark of [false, true]) {
    const card = resolve('var(--mc-card)', dark)
    assert.ok(contrast(resolve(ink, dark), card) >= 3, dark ? 'dark' : 'light')
  }
})

test('a described radio is named by its label and described by its description, in the secondary ink', () => {
  const html = renderToString(
    h(ui.Choice, {
      label: 'Pick',
      name: 'pick',
      options: [
        { value: 'a b', label: 'A', description: 'What A means.' },
        { value: 'c', label: 'C' },
      ],
    }),
  )
  const [described, plain] = html.match(/<input[^>]*>/g)
  assert.doesNotMatch(described, /aria-(labelledby|describedby)="[^"]*\s/)
  const labelledby = /aria-labelledby="([^"]+)"/.exec(described)[1]
  const describedby = /aria-describedby="([^"]+)"/.exec(described)[1]
  assert.ok(html.includes(`<span id="${labelledby}">A</span>`))
  assert.match(
    html,
    new RegExp(
      `<span (?=[^>]*id="${describedby}")(?=[^>]*class="mc-choice-description")[^>]*>What A means\\.</span>`,
    ),
  )
  assert.doesNotMatch(plain, /aria-labelledby|aria-describedby/)
  assert.ok(html.includes('<span>C</span>'))

  const rule = /\.mc-choice-description \{([^}]*)\}/.exec(styles)[1]
  const ink = /(?<![-\w])color:\s*([^;]+);/.exec(rule)[1]
  assert.equal(ink, 'var(--mc-ink-secondary)')
  for (const dark of [false, true]) {
    for (const ground of ['card', 'ground']) {
      const on = resolve(`var(--mc-${ground})`, dark)
      assert.ok(contrast(resolve(ink, dark), on) >= 4.5, `${ground} ${dark}`)
    }
  }
})

test('Choice cards renders a fieldset of native radios, each card named by its label and described by its sentence, its tone a class, with no script', () => {
  const html = renderToString(
    h(ui.Choice, {
      look: 'cards',
      label: 'Verdict',
      name: 'verdict',
      defaultValue: 'no',
      'aria-describedby': 'status',
      options: [
        {
          value: 'a b',
          label: 'A',
          description: 'What A says.',
          tone: 'problem',
        },
        { value: 'no', label: 'B', description: 'What B says.' },
      ],
    }),
  )
  assert.match(
    html,
    /^<fieldset class="mc-choice-group mc-choice-cards" aria-describedby="status"><legend class="mc-label mc-type-label">Verdict<\/legend>/,
  )
  const cards = html.match(/<label class="mc-choice-card [^"]*">/g)
  assert.deepEqual(cards, [
    '<label class="mc-choice-card mc-choice-card-problem">',
    '<label class="mc-choice-card mc-choice-card-neutral">',
  ])
  const inputs = html.match(/<input[^>]*>/g)
  assert.equal(inputs.length, 2)
  for (const input of inputs) {
    assert.match(input, /type="radio"/)
    assert.match(input, /name="verdict"/)
    assert.match(input, /class="mc-choice-input"/)
    const labelledby = /aria-labelledby="([^"]+)"/.exec(input)[1]
    const describedby = /aria-describedby="([^"]+)"/.exec(input)[1]
    assert.doesNotMatch(labelledby + describedby, /\s/)
    assert.match(
      html,
      new RegExp(`<span id="${labelledby}" class="mc-choice-card-label">`),
    )
    assert.match(
      html,
      new RegExp(
        `<span id="${describedby}" class="mc-choice-card-description">`,
      ),
    )
  }
  assert.ok(inputs[1].includes('checked=""'))
  assert.doesNotMatch(html, /<script|title=/)
})

test('Choice cards with multiple renders a fieldset of native checkboxes under one name, each named by its label and described by its sentence, its defaultValue checked, with no script', () => {
  const html = renderToString(
    h(ui.Choice, {
      look: 'cards',
      label: 'Verdict',
      name: 'verdict',
      multiple: true,
      defaultValue: ['a b', 'no'],
      options: [
        { value: 'a b', label: 'A', description: 'What A says.' },
        { value: 'no', label: 'B', description: 'What B says.' },
      ],
    }),
  )
  const inputs = html.match(/<input[^>]*>/g)
  assert.equal(inputs.length, 2)
  for (const input of inputs) {
    assert.match(input, /type="checkbox"/)
    assert.match(input, /name="verdict"/)
    assert.match(input, /checked=""/)
    const labelledby = /aria-labelledby="([^"]+)"/.exec(input)[1]
    const describedby = /aria-describedby="([^"]+)"/.exec(input)[1]
    assert.match(
      html,
      new RegExp(`<span id="${labelledby}" class="mc-choice-card-label">`),
    )
    assert.match(
      html,
      new RegExp(
        `<span id="${describedby}" class="mc-choice-card-description">`,
      ),
    )
  }
  assert.doesNotMatch(html, /<script|type="radio"/)
})

test('each Choice cards tone reads only its own --mc-tone roles, and its bar, outline and words hold their contrast in light and dark', () => {
  const rule = (selector) =>
    new RegExp(`${selector.replace(/[.()]/g, '\\$&')} \\{([^}]*)\\}`).exec(
      styles,
    )[1]
  for (const tone of [
    'positive',
    'progress',
    'caution',
    'problem',
    'neutral',
  ]) {
    assert.deepEqual(
      [
        ...rule(`.mc-choice-card-${tone}`).matchAll(/(--[\w-]+):\s*([^;]+);/g),
      ].map((m) => [m[1], m[2]]),
      [
        ['--mc-choice-card-fill', `var(--mc-tone-${tone}-fill)`],
        ['--mc-choice-card-ink', `var(--mc-tone-${tone}-ink)`],
      ],
      tone,
    )
    const fill = `var(--mc-tone-${tone}-fill)`
    const ink = `var(--mc-tone-${tone}-ink)`
    for (const dark of [false, true]) {
      const mode = `${tone} ${dark ? 'dark' : 'light'}`
      const card = resolve('var(--mc-card)', dark)
      // The label's ink, over the wash's whole run from fill to card.
      assert.ok(contrast(resolve(ink, dark), resolve(fill, dark)) >= 4.5, mode)
      assert.ok(contrast(resolve(ink, dark), card) >= 4.5, mode)
      // The sentence, in the primary ink: the secondary holds 4.49:1 on the
      // dark caution fill. Over the same run.
      const secondary = resolve('var(--mc-ink)', dark)
      assert.ok(
        contrast(secondary, resolve(fill, dark)) >= 4.5,
        `${mode} sentence`,
      )
      assert.ok(contrast(secondary, card) >= 4.5, `${mode} sentence`)
      // The bar and the chosen outline tell the card apart from the page, and
      // the outline tells chosen from not, which the fills alone cannot: the
      // tone fills sit close to the card, as the Stepper's did in dark.
      assert.ok(contrast(resolve(ink, dark), card) >= 3, `${mode} bar`)
      assert.ok(
        contrast(resolve(ink, dark), resolve(fill, dark)) >= 3,
        `${mode} outline`,
      )
    }
  }
  const body = rule('.mc-choice-card')
  assert.match(
    body,
    /border-inline-start:\s*[\d.]+rem solid var\(--mc-choice-card-ink\)/,
  )
  assert.match(
    body,
    /linear-gradient\(\s*to right,\s*var\(--mc-choice-card-fill\),\s*var\(--mc-card\)/,
  )
  const chosen = rule('.mc-choice-card:has(:checked)')
  assert.match(chosen, /background:\s*var\(--mc-choice-card-fill\)/)
  assert.match(chosen, /outline:\s*3px solid var\(--mc-choice-card-ink\)/)
  // The unchosen border is 1px in --mc-line-input, which in dark is the
  // neutral ink itself: the outline differs from it in width, in every tone.
  const border = /border:\s*(\d+)px solid var\(--mc-line-input\)/.exec(
    rule('.mc-choice-card'),
  )
  assert.ok(border, 'the unchosen border reads --mc-line-input')
  assert.ok(Number(/outline:\s*(\d+)px/.exec(chosen)[1]) >= 3 * border[1])
  for (const tone of ['positive', 'progress', 'caution', 'problem', 'neutral'])
    for (const dark of [false, true])
      if (
        resolve(`var(--mc-tone-${tone}-ink)`, dark) ===
        resolve('var(--mc-line-input)', dark)
      )
        assert.equal(tone, 'neutral', 'only neutral in dark shares the border')
  assert.match(rule('.mc-choice-card:dir(rtl)'), /linear-gradient\(\s*to left,/)
  // Nothing in a chosen card takes room: no border or padding changes.
  assert.doesNotMatch(chosen, /border|padding|margin|font-weight/)
  assert.match(rule('.mc-choice-card-description'), /color:\s*var\(--mc-ink\);/)
  const label = rule('.mc-choice-card-label')
  assert.match(label, /color:\s*var\(--mc-choice-card-ink\)/)
})

test('the segments thumb fills with --mc-fill-solid, 3:1 on --mc-card, and the label over it reads the on-fill ink, 4.5:1, in light and dark', () => {
  const thumb = /\.mc-segments-thumb \{([^}]*)\}/.exec(styles)[1]
  assert.equal(/background:\s*([^;]+);/.exec(thumb)[1], 'var(--mc-fill-solid)')
  const label = /\.mc-segment:has\(:checked\) \{([^}]*)\}/.exec(styles)[1]
  assert.equal(/color:\s*([^;]+);/.exec(label)[1], 'var(--mc-ink-on-fill)')
  for (const dark of [false, true]) {
    const fill = resolve('var(--mc-fill-solid)', dark)
    const mode = dark ? 'dark' : 'light'
    assert.ok(contrast(fill, resolve('var(--mc-card)', dark)) >= 3, mode)
    assert.ok(
      contrast(resolve('var(--mc-ink-on-fill)', dark), fill) >= 4.5,
      mode,
    )
  }
})

test('the series roles hold 3:1 on the card in light and dark, and --mc-series is the first', () => {
  for (const dark of [false, true]) {
    const card = resolve('var(--mc-card)', dark)
    for (const role of ['series', 'series-1', 'series-2', 'series-3']) {
      const series = resolve(`var(--mc-${role})`, dark)
      assert.ok(
        contrast(series, card) >= 3,
        `${role} ${dark ? 'dark' : 'light'}`,
      )
    }
    assert.equal(
      resolve('var(--mc-series)', dark),
      resolve('var(--mc-series-1)', dark),
    )
  }
})

test('an inverse Button is white on Purple ink, 3:1 on Purple and night, label 4.5:1', () => {
  const rule = /\.mc-button-inverse \{([^}]*)\}/.exec(styles)[1]
  const reads = [
    /background:\s*([^;]+);/.exec(rule)[1],
    /color:\s*([^;]+);/.exec(rule)[1],
    /\.mc-button-inverse:hover:not\(:disabled, \[aria-disabled=.true.\]\) \{[^}]*background:\s*([^;]+);/.exec(
      styles,
    )[1],
    /--mc-focus-color:\s*([^;]+);/.exec(rule)[1],
  ]
  for (const value of reads) assert.equal(resolve(value, true), resolve(value))
  const [fill, label, hover, ring] = reads.map((value) => resolve(value))
  assert.equal(fill.toUpperCase(), '#FFF')
  assert.equal(label, resolve('var(--mc-purple-bold)'))
  assert.equal(hover, resolve('var(--mc-purple-tint)'))
  // Both grounds, and Purple mid, hold 3:1.
  for (const ground of ['fill-solid', 'night', 'purple-mid']) {
    const g = resolve(`var(--mc-${ground})`)
    assert.ok(contrast(fill, g) >= 3, ground)
    assert.ok(contrast(ring, g) >= 3, `ring on ${ground}`)
  }
  assert.ok(contrast(label, fill) >= 4.5, 'label on white')
  assert.ok(contrast(label, hover) >= 4.5, 'label on hover')
})

const citation = {
  title: 'Cost & Impact: 50% of the_data #1',
  authors: ['Doe, Jane', 'Roe, Richard'],
  date: '2026-11-10',
  publisher: 'MetaCensus',
  url: 'https://example.org/cite_this?a=1&b=2#top',
}

// The expected files are what a person imports into Zotero and EndNote by hand.
test('the formatters write the committed expected files', () => {
  const dir = '../test/fixtures/cite-this-page'
  assert.equal(ui.formatRis(citation), read(`${dir}.ris`))
  assert.equal(ui.formatBibtex(citation), read(`${dir}.bib`))
  assert.equal(`${ui.formatCitationText(citation)}\n`, read(`${dir}.txt`))
})

test('RIS ends in `ER  - ` and BibTeX is one @misc entry', () => {
  const ris = ui.formatRis(citation)
  assert.ok(ris.endsWith('\nER  - '))
  assert.equal(ris.match(/^AU {2}- /gm)?.length, 2)
  assert.ok(ui.formatRis({ ...citation, title: 'A\nB' }).includes('TI  - A B'))
  const bib = ui.formatBibtex(citation)
  assert.equal(bib.match(/^@/gm)?.length, 1)
  assert.match(bib, /howpublished = \{\\url\{/)
  assert.ok(bib.includes(`url = {${citation.url}}`))
  assert.ok(bib.includes(`\\url{${citation.url}}`))
  assert.ok(bib.includes('Cost \\& Impact: 50\\% of the\\_data \\#1'))
  assert.match(ui.formatBibtex({ ...citation, title: '{a}' }), /\\\{a\\\}/)
})

test('CiteThisPage is a labelled button, and renders nothing without a url', () => {
  const html = renderToString(
    h(ui.CiteThisPage, { citation, risHref: '/c.ris', bibHref: '/c.bib' }),
  )
  assert.match(html, /^<div class="mc-float mc-cite"/)
  assert.match(
    html,
    /<button[^>]*aria-expanded="false"[^>]*aria-label="Cite this page"/,
  )
  assert.doesNotMatch(html, /<script/)
  const none = renderToString(
    h(ui.CiteThisPage, {
      citation: { ...citation, url: '' },
      risHref: '/c.ris',
      bibHref: '/c.bib',
    }),
  )
  assert.equal(none, '')
})

test('each audience icon is a labelled image with a mask of its own', () => {
  assert.deepEqual(Object.keys(ui.AUDIENCE_LABELS), [...ui.AUDIENCES])
  const html = renderToString(
    h(
      'div',
      null,
      ui.AUDIENCES.map((audience) =>
        h(ui.AudienceIcon, { audience, key: audience }),
      ),
      h(ui.AudienceIcon, { audience: 'funders' }),
    ),
  )
  for (const label of Object.values(ui.AUDIENCE_LABELS))
    assert.ok(html.includes(`role="img" aria-label="${label}"`), label)
  const ids = [...html.matchAll(/<mask id="([^"]+)"/g)].map((m) => m[1])
  assert.equal(ids.length, ui.AUDIENCES.length + 1)
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ids) assert.ok(html.includes(`mask="url(#${id})"`), id)
})

test('each AudienceIcon is its golden markup', (t) => {
  const markup = ui.AUDIENCES.map((audience) =>
    renderToStaticMarkup(h(ui.AudienceIcon, { audience })),
  )
  t.assert.fileSnapshot(
    `${markup.join('\n')}\n`,
    join(import.meta.dirname, 'expected/audience-icons.html'),
    { serializers: [(value) => value] },
  )
})

test('each content glyph is a filled pictogram on the icon frame, hidden or labelled', () => {
  const glyphs = {
    CodeGlyph: 'Lucide code-xml',
    ResearchGlyph: 'drawn here',
    RegulationGlyph: 'drawn here',
    FundingGlyph: 'drawn here',
    PartnershipGlyph: 'drawn here',
  }
  const root = (html) => html.match(/^<svg([^>]*)>/)[1]
  const frame = root(renderToStaticMarkup(h(ui.CheckIcon)))
  for (const [name, source] of Object.entries(glyphs)) {
    const Glyph = ui[name]
    assert.equal(Glyph.displayName, name)
    assert.equal(Glyph.source, source, name)
    const html = renderToStaticMarkup(h(Glyph))
    assert.equal(root(html), frame, name)
    assert.match(root(html), /aria-hidden="true"/, name)
    assert.match(root(html), /class="mc-icon"/, name)
    assert.equal(
      html.match(
        /<g transform="scale\(2\.4\) translate\(17 [\d.]+\)" fill="currentColor" stroke="none">/g,
      )?.length,
      1,
      name,
    )
    const outside = html.replace(/<mask\b.*?<\/mask>/gs, '')
    for (const [, value] of outside.matchAll(/\b(?:fill|stroke)="([^"]*)"/g))
      assert.match(value, /^(none|currentColor)$/, name)
    const labelled = renderToStaticMarkup(
      h(Glyph, { label: 'Named', className: 'x' }),
    )
    assert.match(root(labelled), /role="img" aria-label="Named"/, name)
    assert.doesNotMatch(root(labelled), /aria-hidden/, name)
    assert.match(root(labelled), /class="mc-icon x"/, name)
  }
  const two = renderToStaticMarkup(
    h('div', null, h(ui.FundingGlyph), h(ui.FundingGlyph)),
  )
  const ids = [...two.matchAll(/<mask id="([^"]+)"/g)].map((m) => m[1])
  assert.equal(ids.length, 2)
  assert.notEqual(ids[0], ids[1])
  for (const id of ids) assert.ok(two.includes(`mask="url(#${id})"`), id)
})

test('a ContributorCard renders its name at its level, with or without a bio', () => {
  const card = (props, bio) =>
    renderToString(
      h(ui.ContributorCard, { name: 'Ada Example', level: 3, ...props }, bio),
    )
  const full = card(
    { href: '/ada', role: 'Engineer', metacensusTitle: true, flavor: 'both' },
    h('p', null, 'Bio'),
  )
  assert.match(
    full,
    /<h3 class="mc-contributor-name"><a href="\/ada">Ada Example<\/a><\/h3>/,
  )
  assert.match(full, /mc-contributor-role mc-contributor-title/)
  assert.match(full, /aria-label="Engineering and Quantitative science"/)
  assert.match(full, /mc-contributor-with-bio/)
  assert.match(full, /data-size="large"[^>]*aria-hidden="true">AE</)
  const bare = card({ image: '/ada.webp' })
  assert.match(
    bare,
    /<img class="mc-person-mark-photo" src="\/ada.webp" alt="" loading="lazy"\/>/,
  )
  assert.doesNotMatch(bare, /mc-contributor-bio|mc-flavor/)
  assert.match(
    renderToString(h(ui.ContributorFlavorKey)),
    /<ul role="list" aria-label="Contributor flavors" class="mc-flavor-key">/,
  )
})

test('a Meter renders its role, values and text on the server, and refuses a range or value that does not hold', () => {
  const html = renderToStaticMarkup(
    h(ui.Meter, { label: 'For', value: 5, max: 12 }),
  )
  assert.match(html, /role="meter"/)
  assert.match(html, /aria-valuenow="5"/)
  assert.match(html, /aria-valuemin="0"/)
  assert.match(html, /aria-valuemax="12"/)
  assert.match(html, /aria-valuetext="42%"/)
  assert.match(html, /aria-labelledby="/)
  assert.throws(
    () => renderToStaticMarkup(h(ui.Meter, { label: 'x', value: 2 })),
    RangeError,
  )
  assert.throws(
    () =>
      renderToStaticMarkup(
        h(ui.Meter, { label: 'x', value: 0, min: 1, max: 1 }),
      ),
    RangeError,
  )
})

test('a Stepper says each step’s state in words, marks the current one, and refuses a current out of range', () => {
  const stepper = (props) =>
    renderToString(
      h(ui.Stepper, { label: 'Progress', steps: ['A', 'B', 'C'], ...props }),
    ).replaceAll('<!-- -->', '')
  const html = stepper({ current: 1, className: 'extra' })
  assert.match(
    html,
    /^<div class="mc-stepper extra"><ol role="list" aria-label="Progress" class="mc-stepper-bar">/,
  )
  assert.match(
    html,
    /<\/ol><p class="mc-stepper-caption mc-type-caption">B · step .*2.* of .*3.*<\/p><\/div>$/,
  )
  assert.match(stepper({ current: 3 }), /All .*3.* steps done<\/p>/)
  assert.deepEqual(html.match(/mc-stepper-(done|current|todo)"/g), [
    'mc-stepper-done"',
    'mc-stepper-current"',
    'mc-stepper-todo"',
  ])
  assert.equal(html.match(/aria-current="step"/g).length, 1)
  assert.match(html, /done: <\/span><span class="mc-stepper-label">A</)
  assert.match(html, /current: <\/span><span class="mc-stepper-label">B</)
  assert.match(html, /to do: <\/span><span class="mc-stepper-label">C</)
  assert.equal(html.match(/<svg/g).length, 1)
  assert.doesNotMatch(html, /<(a|button)\b|tabindex|title=/)
  const all = stepper({ current: 3 })
  assert.equal(all.match(/mc-stepper-done"/g).length, 3)
  assert.doesNotMatch(all, /aria-current/)
  assert.match(
    stepper({
      current: 0,
      doneLabel: 'fait',
      currentLabel: 'en cours',
      todoLabel: 'à faire',
    }),
    /en cours: .*à faire: /,
  )
  for (const current of [-1, 4]) {
    assert.throws(() => stepper({ current }), {
      name: 'RangeError',
      message: new RegExp(`current ${current}\\b`),
    })
  }
})

test('the Stepper’s fills hold 4.5:1 for words, 3:1 current against the rest and 1.3:1 done against to-do, in light and dark', () => {
  const fills = {}
  for (const state of ['done', 'current', 'todo']) {
    const rule = new RegExp(`\\.mc-stepper-${state} \\{([^}]*)\\}`).exec(
      styles,
    )[1]
    fills[state] = [
      /background:\s*([^;]+);/.exec(rule)[1],
      /(?<![-\w])color:\s*([^;]+);/.exec(rule)[1],
    ]
  }
  for (const dark of [false, true]) {
    const at = (state) => fills[state].map((role) => resolve(role, dark))
    const mode = dark ? 'dark' : 'light'
    for (const state of Object.keys(fills)) {
      const [fill, ink] = at(state)
      assert.ok(contrast(ink, fill) >= 4.5, `${state} words, ${mode}`)
    }
    const [done, current, todo] = ['done', 'current', 'todo'].map(
      (state) => at(state)[0],
    )
    assert.ok(contrast(current, done) >= 3, `current on done, ${mode}`)
    assert.ok(contrast(current, todo) >= 3, `current on to-do, ${mode}`)
    assert.ok(contrast(done, todo) >= 1.3, `done on to-do, ${mode}`)
  }
})

// WebKit drops the list role of a `<ul>` or `<ol>` styled `list-style: none`
// unless it says `role="list"`.
test('every list styles.css unmarks says it is a list', () => {
  const unmarked = new Set()
  const css = read('../packages/library-ui/src/css/styles.css').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  )
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/list-style(-type)?\s*:[^;}]*\bnone\b/i.test(body)) continue
    for (const selector of selectors.split(',')) {
      const last = selector
        .trim()
        .split(/[\s>+~]+/)
        .at(-1)
        .replace(/:[\w-]+\([^)]*\)/g, '')
      const names = [...last.matchAll(/\.([\w-]+)/g)]
      assert.ok(
        names.length > 0,
        `${selector.trim()} sets list-style: none on no class a render can find`,
      )
      for (const [, name] of names) unmarked.add(name)
    }
  }
  assert.ok(unmarked.size > 0)
  const lists =
    [
      renderToString(nav),
      shell(),
      renderToString(h(ui.SiteHeader)),
      renderToString(h(ui.Checklist, { items: [{ label: 'A', done: true }] })),
      renderToString(h(ui.Stepper, { label: 'P', steps: ['A'], current: 0 })),
      renderToString(h(ui.ListDiff, { before: ['A'], after: [] })),
      renderToString(
        h(ui.Attribution, {
          steps: [
            { kind: 'made', actor: tool, at: '2026-12-01' },
            { kind: 'changed', actor: person, at: '2026-12-02' },
          ],
        }),
      ),
      renderToString(
        h(ui.Timeline, {
          label: 'H',
          events: [{ id: 'a', at: '2026-12-01', actor: tool, act: 'did' }],
        }),
      ),
      renderToString(
        h(ui.CommentThread, {
          about: 'A',
          level: 2,
          comments: [{ id: 'a', author: person, at: '2026-12-01', body: 'B' }],
        }),
      ),
      renderToString(
        h(ui.Backlinks, { evidence, place: 'gone', label: 'Cited by' }),
      ),
      renderToString(h(ui.ContributorFlavorKey)),
      renderToString(
        h(ui.Dialog, {
          open: false,
          title: 'A',
          levels: [{ title: 'B', content: 'C' }],
          onBack() {},
          onClose() {},
        }),
      ),
      renderToString(
        h(ui.Legend, {
          items: [{ label: 'A', series: 1, shape: 'circle' }],
        }),
      ),
      renderToString(
        h(ui.PageHeader, {
          title: 'T',
          breadcrumb: [{ href: '/', label: 'A' }],
        }),
      ),
    ]
      .join('')
      .match(/<[uo]l\b[^>]*>/g) ?? []
  const classes = (tag) => / class="([^"]*)"/.exec(tag)?.[1].split(' ') ?? []
  for (const name of unmarked) {
    const styled = lists.filter((tag) => classes(tag).includes(name))
    assert.ok(styled.length > 0, `no rendered list carries .${name}`)
    for (const tag of styled) assert.match(tag, / role="list"/, tag)
  }
})

test('no mark and no brand token carries a gradient', () => {
  const sources = {
    'src/glyphs/marks/Marks.tsx': read(
      '../packages/library-ui/src/glyphs/marks/Marks.tsx',
    ),
    'src/css/tokens.css': read('../packages/library-ui/src/css/tokens.css'),
    ...Object.fromEntries(
      readdirSync(join(import.meta.dirname, '../packages/library-ui/marks'))
        .filter((f) => f.endsWith('.svg'))
        .map((f) => [`marks/${f}`, read(`../packages/library-ui/marks/${f}`)]),
    ),
  }
  for (const [name, text] of Object.entries(sources)) {
    assert.doesNotMatch(text, /gradient/i, name)
  }
  for (const variant of ['auto', 'solid', 'reversed']) {
    for (const C of [
      ui.MetaCensusMark,
      ui.MetaCensusLockup,
      ui.MetaCensusWordmark,
    ]) {
      assert.doesNotMatch(renderToString(h(C, { variant })), /gradient/i)
    }
  }
})

test('the float line holds 3:1 on the ground, the card and the float fill, and the ink 4.5:1 on the float fill, in light and dark', () => {
  for (const dark of [false, true]) {
    const mode = dark ? 'dark' : 'light'
    const line = resolve('var(--mc-float-line)', dark)
    const fill = resolve('var(--mc-float-fill)', dark)
    for (const under of ['ground', 'card']) {
      const on = resolve(`var(--mc-${under})`, dark)
      assert.ok(contrast(line, on) >= 3, `line on ${under} ${mode}`)
    }
    assert.ok(contrast(line, fill) >= 3, `line on fill ${mode}`)
    for (const ink of ['ink', 'ink-secondary']) {
      const c = contrast(resolve(`var(--mc-${ink})`, dark), fill)
      assert.ok(c >= 4.5, `${ink} on fill ${mode}`)
    }
  }
  assert.equal(resolve('var(--mc-float-fill)'), '#fff')
  assert.ok(
    luminance(resolve('var(--mc-float-fill)', true)) >
      luminance(resolve('var(--mc-card)', true)),
    'one step lighter than the card in dark',
  )
})

test('the check fill holds 3:1 on the ground and the card, and the tick 3:1 on it, in light and dark', () => {
  for (const dark of [false, true]) {
    const mode = dark ? 'dark' : 'light'
    const check = resolve('var(--mc-fill-check)', dark)
    for (const under of ['ground', 'card'])
      assert.ok(
        contrast(check, resolve(`var(--mc-${under})`, dark)) >= 3,
        `check on ${under} ${mode}`,
      )
    assert.ok(
      contrast(resolve('var(--mc-ink-on-fill)', dark), check) >= 3,
      `tick on check ${mode}`,
    )
  }
})

test('the form kit renders every checkbox and radio with mc-choice-input', () => {
  const html = renderToString(
    h(
      'form',
      null,
      h(ui.Checkbox, { label: 'Agree' }),
      h(ui.Choice, {
        label: 'Pick',
        name: 'pick',
        options: [
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ],
      }),
      h(ui.Checklist, {
        items: [{ label: 'One', done: true }],
        onToggle() {},
      }),
    ),
  )
  const inputs = html.match(/<input [^>]*>/g)
  for (const input of inputs) assert.match(input, /class="mc-choice-input"/)
})

test('theme.css builds bg-mc-float-fill, border-mc-float-line and shadow-mc-float', async () => {
  const tw = await compile(
    `${read('../packages/library-ui/src/css/theme.css')}\n@tailwind utilities;`,
  )
  const css = tw.build([
    'bg-mc-float-fill',
    'border-mc-float-line',
    'shadow-mc-float',
  ])
  assert.ok(css.includes('background-color: var(--mc-float-fill)'))
  assert.ok(css.includes('border-color: var(--mc-float-line)'))
  assert.ok(css.includes('var(--mc-shadow-float)'))
})

test('styles.css casts no shadow but --mc-shadow-float, --mc-shadow-raised on a docked button and a held table column, --mc-shadow-modal on a dialog and, in the air, --mc-shadow-lift, besides none, inset and ring shadows, and reads no --mc-shadow', () => {
  const css = styles.replace(/\/\*[\s\S]*?\*\//g, '')
  const shadows = [...css.matchAll(/(?<![-\w])box-shadow:\s*([^;]+);/g)].map(
    (m) => m[1].replace(/\s+/g, ' ').trim(),
  )
  assert.ok(shadows.includes('var(--mc-shadow-float)'))
  for (const value of shadows) {
    assert.ok(
      value === 'var(--mc-shadow-float)' ||
        value === 'var(--mc-shadow-raised)' ||
        value === 'var(--mc-shadow-lift)' ||
        value === 'var(--mc-shadow-modal)' ||
        value === 'none' ||
        value.startsWith('inset ') ||
        /^0 0 0 [\d.]+(px|rem) /.test(value),
      `${value} is neither the float shadow, none, inset nor a ring`,
    )
  }
  assert.doesNotMatch(css, /var\(--mc-shadow\)/)
})

test("Nav's items spread their linkProps first, and `current` sets aria-current over theirs", () => {
  const html = renderToString(
    h(ui.Nav, {
      links: [
        { href: '/a', label: 'A', linkProps: routed('a') },
        {
          href: '/b',
          label: 'B',
          current: true,
          linkProps: { ...routed('b'), 'aria-current': 'location' },
        },
        { href: '/c', label: 'C', linkProps: { 'aria-current': 'location' } },
      ],
    }),
  )
  assert.deepEqual(hrefs(html), ['/a', '/b', '/c'])
  assert.match(
    html,
    /<a (?=[^>]*rel="next")(?=[^>]*data-router="a")(?=[^>]*href="\/a")/,
  )
  assert.deepEqual(currentLinks(html), ['B'])
  assert.match(html, /aria-current="location"[^>]*>(?:<span[^>]*>)?C</)
})

test("PageHeader's crumbs take linkProps and keep their own href", () => {
  const html = renderToString(
    h(ui.PageHeader, {
      title: 'T',
      breadcrumb: [{ href: '/s', label: 'Studies', linkProps: routed('s') }],
    }),
  )
  assert.deepEqual(hrefs(html), ['/s'])
  assert.match(html, /<a (?=[^>]*rel="next")(?=[^>]*data-router="s")/)
})

test("Header's home link takes homeLinkProps and keeps its href and class", () => {
  const html = renderToString(
    h(ui.Header, { homeHref: '/h', homeLinkProps: routed('h') }),
  )
  assert.deepEqual(hrefs(html), ['/h'])
  assert.match(
    html,
    /<a (?=[^>]*rel="next")(?=[^>]*data-router="h")(?=[^>]*class="mc-header-home")/,
  )
})

test("NotFound's home link takes homeLinkProps and keeps its href and class", () => {
  const html = renderToString(
    h(ui.NotFound, { homeHref: '/h', homeLinkProps: routed('h') }),
  )
  assert.deepEqual(hrefs(html), ['/h'])
  assert.match(html, /<a (?=[^>]*rel="next")(?=[^>]*data-router="h")/)
  assert.match(html, /<a [^>]*class="mc-button mc-button-primary"/)
  assert.doesNotMatch(html, /<div[^>]*data-router/)
})

test('an Input server-renders the keyboard hints its type derives', () => {
  const html = renderToString(h(ui.Input, { type: 'email', 'aria-label': 'E' }))
  assert.match(html, /autoCapitalize="none"/)
  assert.match(html, /autoCorrect="off"/)
  assert.match(html, /spellCheck="false"/)
  assert.match(html, /inputMode="email"/)
  assert.doesNotMatch(
    renderToString(h(ui.Input, { 'aria-label': 'N' })),
    /autoCapitalize/,
  )
})

test('a Timeline writes a day the way longDate does, as its day label and in a row', () => {
  const at = '2025-09-30T14:05:00Z'
  const events = [
    {
      id: 'a',
      at,
      actor: { kind: 'person', name: 'A. Example' },
      act: 'wrote',
    },
  ]
  const said = longDate(new Date(at))
  assert.equal(said, '30 Sept 2025')
  const day = text(renderToString(h(ui.Timeline, { events, label: 'History' })))
  assert.ok(day.startsWith(said), day)
  const row = text(
    renderToString(h(ui.Timeline, { events, label: 'History', group: 'none' })),
  )
  assert.ok(row.includes(`${said}, 14:05 UTC`), row)
})
