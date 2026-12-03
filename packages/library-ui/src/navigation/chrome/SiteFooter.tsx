import { useId } from 'react'
import { organization } from '../../brand/organization/facts.js'
import { FOOTER_COLUMNS, TEXT_LICENCE } from '../../brand/site/links.js'
import { Footer } from './Footer.js'
import { onOrigin } from './origin.js'

export function SiteFooter({ origin }: { origin?: string }) {
  const id = useId()
  return (
    <Footer
      homeHref={onOrigin('/', origin)}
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
