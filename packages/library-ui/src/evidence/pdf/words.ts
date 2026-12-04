import { z } from 'zod'

const Run = z
  .object({
    page: z.int().min(1),
    start: z.int().min(0),
    str: z.string(),
    quad: z
      .array(z.number())
      .length(8)
      .describe(
        "User space, in the anchor's corner order, from the font's ascent and descent.",
      ),
    font: z
      .string()
      .describe(
        'The CSS family pdf.js names for its text layer, to measure in.',
      ),
    confidence: z
      .number()
      .min(0)
      .max(1)
      .optional()
      .describe(
        "OCR's certainty of the word, 0 to 1. Absent on a page's own text.",
      ),
  })
  .describe("One text run, at `start` in its page's text.")

const PageText = z
  .object({ text: z.string(), runs: z.array(Run) })
  .describe(
    "A page's text, a line break after each line, and the runs it is made of.",
  )

/** Words OCR read, by page, and the engine that read them. */
export const Words = z.object({
  tool: z.string().min(1),
  pages: z
    .record(
      z
        .string()
        .regex(/^[1-9]\d*$/)
        .pipe(z.coerce.number()),
      PageText,
    )
    .refine(
      (pages) =>
        Object.entries(pages).every(([page, { runs }]) =>
          runs.every((run) => run.page === Number(page)),
        ),
      'Each run lies on the page it is kept under',
    ),
})

export type Words = z.infer<typeof Words>
export type Run = z.infer<typeof Run>
export type PageText = z.infer<typeof PageText>
