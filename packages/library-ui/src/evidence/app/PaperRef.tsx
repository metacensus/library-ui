import type { LinkProps } from '../../ground/link.js'
import type { Tone } from '../../ground/tone.js'
import { formatCount } from '../../ground/count.js'
import { EntityRef } from '../../records/app/EntityRef.js'
import {
  publicationDateText,
  usePaperName,
  type PaperRefPaper,
} from '../paper.js'

export type PaperRefWords = {
  /** Hidden before the name in the link's name, and atop the preview. */
  kindLabel?: string
  /** `{count}` stands for the authors not listed. */
  moreAuthorsLabel?: string
}

/** Each scheme as it is written, keyed in lower case. */
const SCHEMES: Record<string, string> = {
  doi: 'DOI',
  pmid: 'PMID',
  pmcid: 'PMCID',
  arxiv: 'arXiv',
  isbn: 'ISBN',
  handle: 'Handle',
}

const LISTED = 3

/** "Smith JA": the surname, then the given names' initials; a group's name in full. */
function cited({ family, given, literal }: PaperRefPaper['authors'][number]) {
  if (!family) return literal || given
  // A run of capitals is initials already, as PubMed gives them, so an
  // all-caps given name of three letters or fewer, LI or ANN, reads as initials.
  const initials = given
    .split(/[\s.-]+/)
    .map((word) => (/^[A-Z]{1,3}$/.test(word) ? word : word.charAt(0)))
    .join('')
  return initials ? `${family} ${initials}` : family
}

/** A paper's name as a link, its details previewed on hover, focus or a long press. */
export function PaperRef({
  paper,
  href,
  linkProps,
  status,
  kindLabel = 'Paper',
  moreAuthorsLabel = 'and {count} more',
}: PaperRefWords & {
  paper: PaperRefPaper
  href: string
  linkProps?: LinkProps
  /** As EntityRef's `status`. */
  status?: { tone: Tone; label: string }
}) {
  const name = usePaperName()(paper)
  const authors = paper.authors.map(cited).filter(Boolean)
  const more = authors.length - LISTED
  const facts = [
    paper.title,
    authors.slice(0, LISTED).join(', ') +
      (more > 0
        ? ` ${moreAuthorsLabel.replace('{count}', formatCount(more))}`
        : ''),
    [paper.journal, publicationDateText(paper.published)]
      .filter(Boolean)
      .join(' · '),
    (paper.identifiers ?? [])
      .filter(({ value }) => value)
      .map(({ scheme, value }) => {
        const said = SCHEMES[scheme.toLowerCase()]
        return said ? `${said} ${value}` : value
      })
      .join(' · '),
  ].filter((fact): fact is string => !!fact)
  return (
    <span className="mc-paper-ref">
      <EntityRef
        href={href}
        kind={kindLabel}
        facts={facts}
        status={status}
        linkProps={linkProps}
      >
        {name}
      </EntityRef>
    </span>
  )
}
