// A consumer's path: an annotation stored as JSON, parsed by the published Zod
// schema, and given to the reader as a mark's anchor with nothing beside it.
import { expect, test } from '@playwright/test'
import { PdfAnchor } from '@metacensus/library-ui/pdf/anchor'
import { off, shown, targets } from './targets.js'

test('a stored annotation, parsed, is drawn over its quote by PdfPage and PdfReader', async ({
  page,
}) => {
  const t = (await targets()).find(
    ({ url, page }) => url.endsWith('mixed-sizes.pdf') && page === 3,
  )!
  const stored = JSON.stringify({
    '@context': 'http://www.w3.org/ns/anno.jsonld',
    type: 'Annotation',
    body: {
      producer: 'a reader',
      method: 'select',
      tool: 'library-ui',
      time: '2026-12-03T12:00:00Z',
    },
    target: {
      source: { sha256: t.sha256 },
      selector: [
        {
          type: 'PdfQuadSelector',
          quads: [{ page: t.page, points: t.points }],
        },
        { type: 'TextQuoteSelector', exact: t.text },
      ],
    },
  })
  const mark = {
    id: 'm',
    label: t.text,
    anchor: PdfAnchor.parse(JSON.parse(stored)),
  }

  await page.goto('/')
  for (const component of ['PdfPage', 'PdfReader'] as const) {
    await page.evaluate(
      ({ component, url, sha256, n, mark }) => {
        const { pdf, h, mount } = window.harness
        pdf.configurePdf({ assets: '/pdf-assets/' })
        const source = { url, sha256 }
        mount(
          h(
            'main',
            {
              'data-component': component,
              style: { display: 'grid', width: '800px', height: '600px' },
            },
            component === 'PdfPage'
              ? h(pdf.PdfPage, { source, page: n, marks: [mark] })
              : h(pdf.PdfReader, {
                  source,
                  marks: [mark],
                  target: { mark: 'm' },
                }),
          ),
        )
      },
      { component, url: t.url, sha256: t.sha256, n: t.page, mark },
    )
    const measured = await page.waitForFunction((shape) => {
      const drawn = document.querySelector(shape)
      if (!drawn) return
      const view = drawn.closest('.mc-pdf-view')!.getBoundingClientRect()
      const box = drawn.getBoundingClientRect()
      return {
        width: view.width,
        mark: {
          left: box.left - view.left,
          top: box.top - view.top,
          right: box.right - view.left,
          bottom: box.bottom - view.top,
        },
      }
    }, `main[data-component="${component}"] [data-mark="m"] .mc-pdf-shape`)
    const { width, mark: drawn } = (await measured.jsonValue())!
    expect(
      off(drawn, shown(t.screen, [0, 0], width / t.width)),
      component,
    ).toBeLessThanOrEqual(1)
  }
})
