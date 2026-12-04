import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import Ajv2020 from 'ajv/dist/2020.js'
import { PDFDocument, degrees } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { quadFromRect, quadsFromFractions } from '@metacensus/library-ui/pdf'
import { PdfAnchor } from '@metacensus/library-ui/pdf/anchor'
import schema from '@metacensus/library-ui/pdf/anchor.schema.json' with { type: 'json' }

test('quadFromRect runs counter-clockwise from the start-bottom', () => {
  assert.deepEqual(
    quadFromRect([72, 700.5, 180.25, 712]),
    [72, 700.5, 180.25, 700.5, 180.25, 712, 72, 712],
  )
})

test('quadsFromFractions matches pdf.js under each /Rotate and an offset crop box', async () => {
  const file = await PDFDocument.create()
  for (const rotation of [0, 90, 180, 270]) {
    const page = file.addPage([600, 800])
    page.setCropBox(30, 40, 500, 700)
    page.setRotation(degrees(rotation))
  }
  const loading = getDocument({ data: await file.save() })
  const doc = await loading.promise
  const rect = { x: 0.1, y: 0.2, w: 0.3, h: 0.05 }
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const viewport = page.getViewport({ scale: 1 })
    const [quad] = quadsFromFractions([rect], page)
    // Start-bottom, end-bottom, end-top, start-top, as displayed.
    const want = [
      [rect.x, rect.y + rect.h],
      [rect.x + rect.w, rect.y + rect.h],
      [rect.x + rect.w, rect.y],
      [rect.x, rect.y],
    ].flatMap(([u, v]) =>
      viewport.convertToPdfPoint(u * viewport.width, v * viewport.height),
    )
    quad.forEach((got, i) =>
      assert.ok(Math.abs(got - want[i]) <= 0.01, `/Rotate ${page.rotate}`),
    )
  }
  await loading.destroy()
})

const ajv = new Ajv2020().compile(schema)

/** Zod's verdict, once Ajv's on the published schema agrees with it. */
const valid = (anchor) => {
  const verdict = PdfAnchor.safeParse(anchor).success
  assert.equal(ajv(anchor), verdict, `Ajv and Zod on ${JSON.stringify(anchor)}`)
  return verdict
}

const anchor = () => ({
  '@context': 'http://www.w3.org/ns/anno.jsonld',
  type: 'Annotation',
  body: {
    producer: 'a reader',
    method: 'select',
    tool: 'library-ui 0.0.0',
    time: '2026-12-03T12:00:00+01:00',
    confidence: 0.9,
  },
  target: {
    source: {
      sha256:
        'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    },
    selector: [
      {
        type: 'PdfQuadSelector',
        quads: [
          {
            page: 12,
            points: [72, 700.5, 180.25, 700.5, 180.25, 712, 72, 712],
          },
        ],
      },
      {
        type: 'TextQuoteSelector',
        exact: 'the quick brown fox',
        prefix: 'and then ',
        suffix: ' jumped',
      },
    ],
  },
})

test('the schema accepts a full annotation', () => {
  assert.ok(valid(anchor()))
})

test('the schema accepts a body without tool or confidence, and no body', () => {
  const plain = anchor()
  delete plain.body.tool
  delete plain.body.confidence
  assert.ok(valid(plain))
  delete plain.body
  assert.ok(valid(plain))
})

test('the schema rejects a malformed anchor', () => {
  const edits = {
    'a body with a sixth key': (a) => (a.body.status = 'open'),
    'a body with no producer': (a) => delete a.body.producer,
    'an empty producer': (a) => (a.body.producer = ''),
    'a body with no method': (a) => delete a.body.method,
    'a body with no time': (a) => delete a.body.time,
    'a time with no offset': (a) => (a.body.time = '2026-12-03T12:00:00'),
    'a confidence of 1.5': (a) => (a.body.confidence = 1.5),
    'no @context': (a) => delete a['@context'],
    'no type': (a) => delete a.type,
    'no target': (a) => delete a.target,
    'a short hash': (a) =>
      (a.target.source.sha256 = a.target.source.sha256.slice(1)),
    'an uppercase hash': (a) =>
      (a.target.source.sha256 = a.target.source.sha256.toUpperCase()),
    'a quad of 6 numbers': (a) =>
      a.target.selector[0].quads[0].points.splice(6),
    'page 0': (a) => (a.target.selector[0].quads[0].page = 0),
    'a quad selector with no quads': (a) => delete a.target.selector[0].quads,
    'an empty exact': (a) => (a.target.selector[1].exact = ''),
    'a selector with no type': (a) => delete a.target.selector[1].type,
  }
  for (const [name, edit] of Object.entries(edits)) {
    const broken = anchor()
    edit(broken)
    assert.ok(!valid(broken), name)
  }
  assert.ok(!valid(anchor().target), 'the bare target')
})

test('a selector the reader does not know passes and survives a parse', () => {
  const fragment = { type: 'FragmentSelector', value: 'page=12' }
  const withFragment = anchor()
  withFragment.target.selector.push(fragment)
  assert.ok(valid(withFragment))
  assert.deepEqual(PdfAnchor.parse(withFragment).target.selector[2], fragment)
})

test('a parse keeps the members it does not name', () => {
  const full = anchor()
  full.id = 'urn:uuid:7e8f2a10-0000-4000-8000-000000000000'
  full.motivation = 'highlighting'
  full.target.selector[0].refinedBy = { type: 'FragmentSelector', value: 'a' }
  assert.ok(valid(full))
  assert.deepEqual(PdfAnchor.parse(full), full)
})

test('./pdf reaches no zod at run time', () => {
  const queue = [
    createRequire(import.meta.url).resolve('@metacensus/library-ui/pdf'),
  ]
  const seen = new Set()
  while (queue.length > 0) {
    const file = queue.pop()
    if (seen.has(file)) continue
    seen.add(file)
    const source = readFileSync(file, 'utf8')
    for (const [, specifier] of source.matchAll(
      /\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g,
    )) {
      if (specifier.startsWith('.')) queue.push(join(dirname(file), specifier))
      else
        assert.notEqual(specifier.split('/')[0], 'zod', `${file} imports zod`)
    }
  }
  assert.ok(seen.size > 1)
})
