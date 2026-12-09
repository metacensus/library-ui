import { formatCitationText, type Citation } from '../cite.js'
import { Button } from '../../input/Button.js'
import { cn } from '../../ground/cn.js'
import { QuoteIcon } from '../../glyphs/icons/QuoteIcon.js'
import { Float } from '../../containers/app/Float.js'

type CiteThisPageProps = {
  citation: Citation
  /** Where the page serves its RIS file, from `formatRis`. */
  risHref: string
  /** Where the page serves its BibTeX file, from `formatBibtex`. */
  bibHref: string
  className?: string
}

/** A round `Cite this page` button fixed at the viewport's bottom-right
 *  corner. Pressing it grows the button into a panel with the citation as
 *  text and a download link to each file. Pressing the button again, Escape, a
 *  press elsewhere or Tab out closes it. It formats what the page gives it and
 *  renders nothing without a url. Render it once per page, from the layout;
 *  hydrate it alone. */
export function CiteThisPage({
  citation,
  risHref,
  bibHref,
  className,
}: CiteThisPageProps) {
  if (!citation.url?.trim()) return null
  return (
    <Float
      className={cn('mc-cite', className)}
      label="Cite this page"
      icon={<QuoteIcon />}
    >
      <p className="mc-cite-text">{formatCitationText(citation)}</p>
      <p className="mc-cite-downloads">
        <Button variant="secondary" href={risHref} download>
          Download RIS
        </Button>
        <Button variant="secondary" href={bibHref} download>
          Download BibTeX
        </Button>
      </p>
    </Float>
  )
}
