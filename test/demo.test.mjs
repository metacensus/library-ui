import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import pkg from '../package.json' with { type: 'json' }

const root = join(import.meta.dirname, '..')

/** Entries that are input to a consumer's toolchain: nothing a page renders. */
const NOT_ELEMENTS = new Set([
  './inventory/routes.mjs',
  './pdf/anchor.schema.json',
  './pdf-assets/*',
  './theme.css',
  './tailwind3',
  './package.json',
])

/** Published elements no page shows yet. */
const PENDING = new Set([
  'ARROW',
  'ARROW_SEGMENTS',
  'ARROW_VIEWBOX',
  'AUDIENCES',
  'AUDIENCE_LABELS',
  'AudienceIcon',
  'BARS',
  'BAR_RECTS',
  'Button',
  'CAP_RADIUS',
  'Checkbox',
  'Chip',
  'CiteThisPage',
  'ContributorCard',
  'ContributorFlavorKey',
  'Dialog',
  'DisplayControls',
  'Field',
  'FieldError',
  'Footer',
  'Header',
  'Input',
  'LOCKUP_MARK_BOX',
  'LOCKUP_VIEWBOX',
  'Label',
  'LogoArrowMorph',
  'MARK_VIEWBOX',
  'MetaCensusArrow',
  'MetaCensusLockup',
  'MetaCensusMark',
  'MetaCensusWordmark',
  'Nav',
  'Notice',
  'RadioGroup',
  'STROKE_WIDTH',
  'Select',
  'Textarea',
  'WORDMARK_VIEWBOX',
  'barAt',
  'cn',
  'displayScript',
  'formatBibtex',
  'formatCitationText',
  'formatRis',
  'useStill',
  'useTheme',
  'organization/advisoryBoard',
  'organization/cofounders',
  'organization/contributors',
  'organization/humansTxt',
  'organization/organization',
  'organization/organizationJsonLd',
  'organization/organizationJsonLdScript',
  'site-links/FOOTER_COLUMNS',
  'site-links/HEADER_LINKS',
  'site-links/JOIN_PATH',
  'site-links/LEGAL_PATH',
  'site-links/SECTION_LINKS',
  'Header.astro',
  'Footer.astro',
  'OrganizationJsonLd.astro',
  'pdf/PdfPage',
  'pdf/PdfReader',
  'pdf/configurePdf',
  'pdf/quadFromRect',
  'pdf/quadsFromFractions',
  'tokens.css',
  'fonts.css',
  'styles.css',
  'pdf.css',
  'marks/arrow.svg',
  'marks/favicon.svg',
  'marks/mark.svg',
  'marks/wordmark-lockup.svg',
  'marks/wordmark.svg',
])

/** The names `package.json`'s `exports` publishes, as a page lists them. */
async function published() {
  const names = []
  for (const [entry, target] of Object.entries(pkg.exports)) {
    if (NOT_ELEMENTS.has(entry)) continue
    const path = entry.slice(2)
    if (target.default) {
      const module = await import(`../${target.default}`)
      const prefix = path && `${path}/`
      names.push(...Object.keys(module).map((binding) => prefix + binding))
    } else if (path.includes('*')) {
      const [dir, extension] = path.split('/*')
      for (const file of readdirSync(join(root, dir))) {
        if (file.endsWith(extension)) names.push(`${dir}/${file}`)
      }
    } else {
      names.push(path)
    }
  }
  return names
}

/** The `shows` list of each page but the index, read from its source. */
function shown() {
  const pages = join(root, 'demo/src/pages')
  return readdirSync(pages)
    .filter((file) => file.endsWith('.astro') && file !== 'index.astro')
    .map((file) => {
      const list = readFileSync(join(pages, file), 'utf8').match(
        /export const shows = \[([^\]]*)\]/,
      )
      return { file, names: list && [...list[1].matchAll(/'([^']+)'/g)] }
    })
}

test('every published element is shown by a page or pending, and nothing else is named', async () => {
  const pages = shown()
  const named = pages.flatMap(({ names }) => (names ?? []).map((n) => n[1]))
  const elements = await published()
  const unknown = [...named, ...PENDING].filter((n) => !elements.includes(n))

  assert.deepEqual(
    pages.filter(({ names }) => !names).map(({ file }) => file),
    [],
    'pages with no `shows` list of string literals',
  )
  assert.deepEqual(
    elements.filter((n) => !named.includes(n) && !PENDING.has(n)),
    [],
    'published elements that no page shows and the pending list does not hold',
  )
  assert.deepEqual(unknown, [], 'names that are not published elements')
  assert.deepEqual(
    named.filter((n) => PENDING.has(n)),
    [],
    'names both shown and pending',
  )
})
