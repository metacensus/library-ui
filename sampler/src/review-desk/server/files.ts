import type { Source } from '@metacensus/library-ui'
import type { PdfAnchor } from '@metacensus/library-ui/pdf'
import type { Extraction, Paper } from './model'

/** What the sampler's generator writes beside a PDF, `<file>.json`: its hash,
 *  and each phrase it placed, by key. Only the evidence paper has one. */
type Manifest = {
  sha256: string
  anchors: Record<
    string,
    {
      page: number
      quote?: string
      prefix?: string
      suffix?: string
      quads: number[][]
    }
  >
}

/** A paper's PDF as a reader opens it, and the anchors an extraction's
 *  `anchor` names. */
type PaperFile = { source: Source; anchors: Record<string, PdfAnchor> }

/** The anchor a read cites, under the key its place goes by: the anchor's
 *  key beside the file, or the read's id for a passage it holds itself. */
export function citedAnchor(
  { id, anchor }: Extraction,
  { anchors }: PaperFile,
): { key: string; anchor: PdfAnchor } | undefined {
  if (typeof anchor === 'object') return { key: id, anchor }
  const named = anchor === undefined ? undefined : anchors[anchor]
  return named && { key: anchor!, anchor: named }
}

const got = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return response
}

/** The sha256 of an earlier edition of the evidence paper, whose odds-ratio
 *  sentence called it a hazard ratio: a reader holding this edition's file
 *  finds that quote nowhere and lowers the place. */
const EARLIER = 'e'.repeat(64)

/** Each file's hash, so the server downloads a PDF once however often it is
 *  asked; a failed download is forgotten, so a retry downloads again. */
const hashes = new Map<string, Promise<string>>()

const hash = (url: string) => {
  if (!hashes.has(url)) {
    hashes.set(
      url,
      got(url)
        .then((response) => response.arrayBuffer())
        .then((bytes) => crypto.subtle.digest('SHA-256', bytes))
        .then((digest) =>
          Array.from(new Uint8Array(digest), (byte) =>
            byte.toString(16).padStart(2, '0'),
          ).join(''),
        )
        .catch((error: unknown) => {
          hashes.delete(url)
          throw error
        }),
    )
  }
  return hashes.get(url)!
}

const anchorOf = (
  sha256: string,
  { page, quote, prefix, suffix, quads }: Manifest['anchors'][string],
): PdfAnchor => ({
  '@context': 'http://www.w3.org/ns/anno.jsonld',
  type: 'Annotation',
  target: {
    source: { sha256 },
    selector: [
      {
        type: 'PdfQuadSelector',
        quads: quads.map((points) => ({ page, points })),
      },
      ...(quote
        ? [{ type: 'TextQuoteSelector' as const, exact: quote, prefix, suffix }]
        : []),
    ],
  },
})

/** Loads a paper's file: its manifest where it has one, else its bytes to
 *  hash. A paper with no file has none. */
export async function fileOf(paper: Paper): Promise<PaperFile | undefined> {
  if (!paper.file) return undefined
  const manifest: Manifest = paper.file.startsWith('/evidence/')
    ? await (await got(paper.file.replace(/\.pdf$/, '.json'))).json()
    : { sha256: await hash(paper.file), anchors: {} }
  const { sha256 } = manifest
  const { or } = manifest.anchors
  return {
    source: {
      sha256,
      title: paper.title,
      cite: paper.cite,
      pdf: { url: paper.file, sha256 },
    },
    anchors: {
      ...Object.fromEntries(
        Object.entries(manifest.anchors).map(([key, a]) => [
          key,
          anchorOf(sha256, a),
        ]),
      ),
      ...(or?.quote && {
        'or-earlier': anchorOf(EARLIER, {
          ...or,
          quote: or.quote.replace('odds ratio', 'hazard ratio'),
        }),
      }),
    },
  }
}
