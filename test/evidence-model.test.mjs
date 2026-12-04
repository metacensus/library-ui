// The evidence model's resolutionOf, run against the built package, the main
// entry's promise to load no PDF engine, and the sample paper the sampler pins.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { FAMILY_OF } from '@metacensus/library-ui/families'
import { resolutionOf } from '@metacensus/library-ui'
import { paper } from '../sampler/src/evidence/sample.ts'

const sha = 'a'.repeat(64)
const other = 'b'.repeat(64)

const anchor = (on, confidence) => ({
  '@context': 'http://www.w3.org/ns/anno.jsonld',
  type: 'Annotation',
  ...(confidence !== undefined && {
    body: {
      producer: 'extractor v3',
      method: 'locate',
      time: '2026-11-30T08:12:00Z',
      confidence,
    },
  }),
  target: {
    source: { sha256: on },
    selector: [
      {
        type: 'PdfQuadSelector',
        quads: [{ page: 3, points: [0, 0, 1, 0, 1, 1, 0, 1] }],
      },
      { type: 'TextQuoteSelector', exact: 'words' },
    ],
  },
})
const place = (rest) => ({ id: 'p', source: sha, ...rest })

// Each case: the place, what the reader found, and how it lands.
const cases = [
  [
    'an anchor on its source, no confidence',
    place({ anchor: anchor(sha) }),
    undefined,
    'exact',
  ],
  [
    'an anchor on its source, confidence 1',
    place({ anchor: anchor(sha, 1) }),
    undefined,
    'exact',
  ],
  [
    'an anchor the reader found exactly',
    place({ anchor: anchor(sha) }),
    'exact',
    'exact',
  ],
  [
    'confidence below 1',
    place({ anchor: anchor(sha, 0.8) }),
    undefined,
    'approximate',
  ],
  ['confidence 0', place({ anchor: anchor(sha, 0) }), undefined, 'approximate'],
  [
    'an anchor on another sha',
    place({ anchor: anchor(other) }),
    undefined,
    'approximate',
  ],
  [
    'an anchor the reader reanchored',
    place({ anchor: anchor(sha) }),
    'reanchored',
    'approximate',
  ],
  ['a page and no anchor', place({ page: 2 }), undefined, 'page'],
  [
    'a page and no anchor, reanchored',
    place({ page: 2 }),
    'reanchored',
    'page',
  ],
  [
    'an anchor the reader orphaned, with its quad page',
    place({ anchor: anchor(sha) }),
    'orphan',
    'page',
  ],
  [
    'an anchor the reader orphaned, with a page of its own',
    place({ anchor: anchor(sha), page: 2 }),
    'orphan',
    'page',
  ],
  ['a page the reader orphaned', place({ page: 2 }), 'orphan', 'page'],
  ['nothing', place({}), undefined, 'missing'],
  [
    'a quote sought and not anchored',
    place({ quote: 'words' }),
    undefined,
    'missing',
  ],
  ['nothing, orphaned', place({}), 'orphan', 'missing'],
  [
    'an app word of exact',
    place({ page: 2, resolution: 'exact' }),
    undefined,
    'exact',
  ],
  [
    'an app word of approximate over an exact anchor',
    place({ anchor: anchor(sha), resolution: 'approximate' }),
    undefined,
    'approximate',
  ],
  [
    'an app word of approximate, found exactly',
    place({ anchor: anchor(sha), resolution: 'approximate' }),
    'exact',
    'approximate',
  ],
  [
    'an app word of page over an exact anchor',
    place({ anchor: anchor(sha), resolution: 'page' }),
    'exact',
    'page',
  ],
  [
    'an app word of exact, reanchored',
    place({ anchor: anchor(sha), resolution: 'exact' }),
    'reanchored',
    'approximate',
  ],
  [
    'an app word of exact, orphaned',
    place({ anchor: anchor(sha), resolution: 'exact' }),
    'orphan',
    'page',
  ],
  [
    'an app word of missing, found exactly',
    place({ anchor: anchor(sha), resolution: 'missing' }),
    'exact',
    'missing',
  ],
  [
    'an app word of approximate, orphaned with no page',
    place({ resolution: 'approximate' }),
    'orphan',
    'missing',
  ],
]

for (const [name, given, landed, lands] of cases)
  test(`resolutionOf gives ${lands} for ${name}`, () => {
    assert.equal(resolutionOf(given, landed), lands)
  })

test('the evidence elements are keyed in Evidence', () => {
  for (const name of ['MatchBadge', 'Excerpt', 'resolutionOf'])
    assert.equal(FAMILY_OF[name], 'evidence', name)
})

test('nothing the main entry loads imports pdfjs-dist', () => {
  const entry = createRequire(import.meta.url).resolve('@metacensus/library-ui')
  const dist = dirname(entry)
  const seen = new Set()
  const walk = (file) => {
    if (seen.has(file)) return
    seen.add(file)
    const source = readFileSync(file, 'utf8')
    for (const [, spec] of source.matchAll(
      /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g,
    )) {
      assert.doesNotMatch(spec, /^pdfjs-dist/, `${file} imports ${spec}`)
      if (spec.startsWith('.') && spec.endsWith('.js'))
        walk(join(dirname(file), spec))
    }
  }
  walk(entry)
  for (const file of ['Excerpt', 'MatchBadge', 'model'])
    assert.ok(
      seen.has(join(dist, `evidence/${file}.js`)),
      `${file} is reached from the entry`,
    )
})

test('the sample paper the catalogue pages show is what its generator writes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'evidence-paper-'))
  try {
    execFileSync('node', [
      join(import.meta.dirname, '../scripts/evidence-paper.mjs'),
      dir,
    ])
    const made = JSON.parse(
      readFileSync(join(dir, 'evidence-paper.json'), 'utf8'),
    )
    const { file, sha256, title, year, anchors } = made
    assert.deepEqual(
      paper,
      { file, sha256, title, year, anchors },
      'stale: run `node scripts/evidence-paper.mjs <dir>` and paste file, sha256, title, year and anchors of its evidence-paper.json into sampler/src/evidence/sample.ts',
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
