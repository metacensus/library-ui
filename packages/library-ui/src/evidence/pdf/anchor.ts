import { z } from 'zod'

const Quad = z.looseObject({
  page: z.int().min(1),
  points: z
    .array(z.number())
    .length(8)
    .describe(
      "PDF default user space, counter-clockwise from the text's start-bottom: start-bottom, end-bottom, end-top, start-top.",
    ),
})

const PdfQuadSelector = z.looseObject({
  type: z.literal('PdfQuadSelector'),
  quads: z.array(Quad).min(1),
})

const TextQuoteSelector = z.looseObject({
  type: z.literal('TextQuoteSelector'),
  exact: z.string().min(1),
  prefix: z.string().max(32).optional(),
  suffix: z.string().max(32).optional(),
})

/** Kept by a parse, and skipped by a reader. */
const OtherSelector = z.looseObject({
  type: z.string().regex(/^(?!(PdfQuadSelector|TextQuoteSelector)$)/),
})

const Provenance = z.strictObject({
  producer: z
    .string()
    .min(1)
    .describe(
      'The person or agent behind the anchor, as the store names them.',
    ),
  method: z
    .enum(['select', 'locate', 'draw'])
    .describe(
      '`select`: a person selected the text in a reader. `locate`: code found a quote or value in the text layer. `draw`: geometry given directly, as a drawn region or converted rects and fractions.',
    ),
  tool: z
    .string()
    .optional()
    .describe('The software that measured it, with its version.'),
  time: z.iso.datetime({ offset: true }),
  confidence: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe('Absent when asserted.'),
})

export const PdfAnchor = z
  .looseObject({
    '@context': z.literal('http://www.w3.org/ns/anno.jsonld'),
    type: z.literal('Annotation'),
    body: Provenance.optional(),
    target: z.looseObject({
      source: z.looseObject({ sha256: z.string().regex(/^[0-9a-f]{64}$/) }),
      selector: z
        .array(z.union([PdfQuadSelector, TextQuoteSelector, OtherSelector]))
        .min(1),
    }),
  })
  .meta({
    title: 'PdfAnchor',
    description:
      'Where a mark lies on one PDF, and who placed it: a W3C Web Annotation whose body is its provenance. Readers skip selector types they do not know.',
  })

export type PdfAnchor = z.infer<typeof PdfAnchor>
export type Selector = PdfAnchor['target']['selector'][number]
export type PdfQuadSelector = z.infer<typeof PdfQuadSelector>
export type TextQuoteSelector = z.infer<typeof TextQuoteSelector>
export type Quad = z.infer<typeof Quad>
export type Quote = Pick<TextQuoteSelector, 'exact' | 'prefix' | 'suffix'>
