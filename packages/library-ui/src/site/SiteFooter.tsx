import { useId, type ReactNode } from 'react'
import { organization } from './organization/facts.js'
import { FOOTER_COLUMNS, TEXT_LICENCE } from './links.js'
import { Footer } from '../layout/chrome/Footer.js'
import { EvidenceConsensus } from '../glyphs/EvidenceConsensus.js'
import { onOrigin } from './origin.js'

export function SiteFooter({
  origin,
  line,
}: {
  origin?: string
  line?: ReactNode
}) {
  const id = useId()
  return (
    <Footer
      homeHref={onOrigin('/', origin)}
      line={line}
      brand={
        <a href={onOrigin('/', origin)}>
          <EvidenceConsensus />
        </a>
      }
      tagline={
        <>
          {`© ${organization.copyrightYears} ${organization.name}.`} Text
          licensed{' '}
          <a href={TEXT_LICENCE.href} rel="license">
            {TEXT_LICENCE.label}
          </a>
          , except {TEXT_LICENCE.except}.
        </>
      }
    >
      {FOOTER_COLUMNS.map((column, i) => (
        <nav
          key={column.label}
          className="mc-footer-column"
          aria-labelledby={`${id}-${i}`}
        >
          <h2 className="mc-footer-heading" id={`${id}-${i}`}>
            {column.label}
          </h2>
          {column.links.map((link) => (
            <a key={link.href} href={onOrigin(link.href, origin)}>
              {link.label}
            </a>
          ))}
        </nav>
      ))}
    </Footer>
  )
}
