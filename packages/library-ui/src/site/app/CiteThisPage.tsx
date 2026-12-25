import { useEffect, useRef, useState } from 'react'
import { formatCitationText, type Citation } from '../cite.js'
import { Button } from '../../input/Button.js'
import { cn } from '../../ground/cn.js'
import { CheckIcon } from '../../glyphs/icons/CheckIcon.js'
import { icon } from '../../glyphs/icons/icon.js'
import { QuoteIcon } from '../../glyphs/icons/QuoteIcon.js'
import { Float } from '../../containers/app/Float.js'
import { Swap } from '../../motion/Swap.js'

const CopyIcon = icon('CopyIcon', 'Lucide copy', [
  <rect key="r" width="14" height="14" x="8" y="8" rx="2" ry="2" />,
  'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2',
])

/** How long the check holds after a copy. */
const HOLD = 2000

type CiteThisPageProps = {
  citation: Citation
  /** Where the page serves its RIS file, from `formatRis`. */
  risHref: string
  /** Where the page serves its BibTeX file, from `formatBibtex`. */
  bibHref: string
  className?: string
}

/** A round `Cite this page` button fixed at the viewport's bottom-right
 *  corner. Pressing it opens a Popover with the citation as text, one
 *  primary Copy citation, and a link to each file under Download as. A copy
 *  swaps the button's icon to a check for 2s and says "Citation copied";
 *  where the clipboard refuses, the citation is selected and the line says
 *  how to copy it. It formats what the page gives it and
 *  renders nothing without a url. Render it once per page, from the layout;
 *  hydrate it alone. */
export function CiteThisPage({
  citation,
  risHref,
  bibHref,
  className,
}: CiteThisPageProps) {
  const text = useRef<HTMLParagraphElement>(null)
  const [copied, setCopied] = useState<'copied' | 'failed' | null>(null)
  useEffect(() => {
    if (copied !== 'copied') return
    const timer = setTimeout(() => setCopied(null), HOLD)
    return () => clearTimeout(timer)
  }, [copied])
  if (!citation.url?.trim()) return null
  const words = formatCitationText(citation)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(words)
      setCopied('copied')
      // eslint-disable-next-line no-restricted-syntax -- a refused clipboard selects the citation and says how to copy it
    } catch {
      const range = document.createRange()
      range.selectNodeContents(text.current!)
      const selection = getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
      setCopied('failed')
    }
  }

  return (
    <Float
      className={cn('mc-cite', className)}
      label="Cite this page"
      icon={<QuoteIcon />}
      align="end"
    >
      <p ref={text} className="mc-cite-text">
        {words}
      </p>
      <Button
        className="mc-cite-copy"
        onClick={copy}
        icon={
          <Swap value={copied === 'copied' ? 'check' : 'copy'} effect="blur">
            {copied === 'copied' ? <CheckIcon /> : <CopyIcon />}
          </Swap>
        }
      >
        Copy citation
      </Button>
      <p className="mc-cite-said" role="status">
        {copied === 'copied'
          ? 'Citation copied'
          : copied === 'failed'
            ? 'Press Ctrl+C (⌘C) to copy'
            : ''}
      </p>
      <p className="mc-cite-downloads">
        <span>Download as</span>
        <a href={risHref} download>
          RIS
        </a>
        <a href={bibHref} download>
          BibTeX
        </a>
      </p>
    </Float>
  )
}
