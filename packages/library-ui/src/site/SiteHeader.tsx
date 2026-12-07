import type { ReactNode } from 'react'
import { HEADER_LINKS, JOIN_PATH } from './links.js'
import { Button } from '../input/Button.js'
import { Header } from '../layout/chrome/Header.js'
import { Nav } from '../layout/chrome/Nav.js'
import { onOrigin } from './origin.js'

export function SiteHeader({
  currentPath,
  origin,
  actions,
}: {
  currentPath?: string
  origin?: string
  actions?: ReactNode
}) {
  const path = currentPath?.replace(/\/?$/, '/')
  const current = (href: string) =>
    href === '/' ? path === '/' : path?.startsWith(href)
  return (
    <Header
      className="mc-main-bar"
      homeHref={onOrigin('/', origin)}
      nav={
        <Nav
          label="Primary"
          links={HEADER_LINKS.map((link) => ({
            label: link.label,
            href: onOrigin(link.href, origin),
            current: current(link.href),
          }))}
        />
      }
      actions={
        actions === undefined
          ? path !== JOIN_PATH && (
              <Button href={onOrigin(JOIN_PATH, origin)}>Join us</Button>
            )
          : actions
      }
    />
  )
}
