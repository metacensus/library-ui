import { expect, test } from '@playwright/test'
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

const read = (name: string, ext: string) =>
  readFileSync(join(corpus, `${name}.${ext}`))

test("Node's locate and each engine's reanchor place edition 1's targets on edition 2 within a quarter em", async ({
  page,
}, { project }) => {
  const second = read('edition-2', 'pdf')
  const { targets } = JSON.parse(String(read('edition-1', 'json'))) as {
    targets: (Quad & { text: string })[]
  }
  const located = await Promise.all(
    targets.map(async ({ text }) => {
      const anchor = await locate(
        new Uint8Array(second),
        { exact: text },
        { producer: 'a test' },
      )
      if ('reason' in anchor) throw new Error(`${text}: ${anchor.reason}`)
      return quadsOf(anchor)
    }),
  )

  await page.goto('/')
  await page.evaluate(
    ({ sha256, marks }) => {
      const { pdf, h, mount } = window.harness
      pdf.configurePdf({ assets: '/pdf-assets/' })
      mount(
        h(pdf.PdfPage, {
          source: { url: '/corpus/edition-2.pdf', sha256 },
          page: 1,
          marks,
          onResolve: (resolutions) => (window.resolved = resolutions),
        }),
      )
    },
    {
      sha256: sha256(second),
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

  const gaps = resolved.map((r, i) => {
    expect(r.status, targets[i]!.text).toBe('reanchored')
    return quadsOff(quadsOf(r.anchor!), located[i]!)
  })
  test.info().annotations.push({
    type: 'largest gap',
    description: `${Math.max(...gaps)} pt in ${project.name}`,
  })
  for (const [i, gap] of gaps.entries())
    expect.soft(gap, targets[i]!.text).toBeLessThanOrEqual(quarterEm)
})
