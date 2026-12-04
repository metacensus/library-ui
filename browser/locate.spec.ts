import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Quad } from '../packages/library-ui/src/evidence/pdf/anchor.js'
import { quadsOf } from '../packages/library-ui/src/evidence/pdf/geometry.js'
import { locate } from '../packages/library-ui/src/evidence/pdf/locate.js'
import type { PdfResolution } from '@metacensus/library-ui/pdf'
import { annotation, corpus, quadsOff, quarterEm, sha256 } from './targets.js'

declare global {
  interface Window {
    resolved?: PdfResolution[]
  }
}

type Target = Quad & { text: string }

const read = (name: string, ext: string) =>
  readFileSync(join(corpus, `${name}.${ext}`))

const targetsOf = (name: string) =>
  (JSON.parse(String(read(name, 'json'))) as { targets: Target[] }).targets

/** How far, in pt, Node's `locate` and the engine's reanchor place each
 *  target's text in `name` apart. */
async function gaps(page: Page, name: string, targets: Target[]) {
  const bytes = read(name, 'pdf')
  const located = await Promise.all(
    targets.map(async ({ text }) => {
      const anchor = await locate(
        new Uint8Array(bytes),
        { exact: text },
        { producer: 'a test' },
      )
      if ('reason' in anchor) throw new Error(`${text}: ${anchor.reason}`)
      return quadsOf(anchor)
    }),
  )

  await page.evaluate(
    ({ url, sha256, marks }) => {
      const { pdf, h, mount } = window.harness
      pdf.configurePdf({ assets: '/pdf-assets/' })
      window.resolved = undefined
      return mount(
        h(pdf.PdfPage, {
          key: url,
          source: { url, sha256 },
          page: 1,
          marks,
          onResolve: (resolutions) => (window.resolved = resolutions),
        }),
      )
    },
    {
      url: `/corpus/${name}.pdf`,
      sha256: sha256(bytes),
      // Marks of another file, so each is reanchored.
      marks: targets.map(({ text, ...quad }, i) => ({
        id: `m${i}`,
        label: text,
        anchor: annotation(
          'f'.repeat(64),
          { type: 'PdfQuadSelector' as const, quads: [quad] },
          { type: 'TextQuoteSelector' as const, exact: text },
        ),
      })),
    },
  )
  const resolved = (await (
    await page.waitForFunction(() => window.resolved)
  ).jsonValue()) as PdfResolution[]
  return resolved.map((r, i) => {
    expect(r.status, targets[i]!.text).toBe('reanchored')
    return quadsOff(quadsOf(r.anchor!), located[i]!)
  })
}

test("Node's locate and each engine's reanchor place a quote within a quarter em", async ({
  page,
}, { project }) => {
  await page.goto('/')
  const placed = [
    // Edition 1's spelling, on edition 2.
    { name: 'edition-2', targets: targetsOf('edition-1') },
    // A word far into one run.
    { name: 'long-lines', targets: targetsOf('long-lines').slice(0, 1) },
  ]
  const all = []
  for (const { name, targets } of placed) {
    for (const [i, gap] of (await gaps(page, name, targets)).entries()) {
      all.push(gap)
      expect.soft(gap, targets[i]!.text).toBeLessThanOrEqual(quarterEm)
    }
  }
  console.log(`largest gap in ${project.name}: ${Math.max(...all)} pt`)
})
