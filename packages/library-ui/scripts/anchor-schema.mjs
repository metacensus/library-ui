// Writes the PDF anchor's JSON Schema from its Zod schema in dist/, after tsc.
// The file is committed, so CI's clean-tree check holds the two equal.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { PdfAnchor } from '../dist/evidence/pdf/anchor.js'

const schema = z.toJSONSchema(PdfAnchor, {
  io: 'input',
  // A pattern holds each string Zod checks. Ajv refuses a schema naming a
  // `format` it has not been taught, as `date-time` is not by default.
  override: ({ jsonSchema }) => delete jsonSchema.format,
})

writeFileSync(
  join(import.meta.dirname, '../src/evidence/pdf/anchor.schema.json'),
  `${JSON.stringify(schema, null, 2)}\n`,
)
