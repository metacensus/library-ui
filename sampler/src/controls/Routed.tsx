import { useState } from 'react'
import {
  Header,
  Nav,
  NotFound,
  PageHeader,
  type LinkProps,
} from '@metacensus/library-ui'

/** A client router's stand-in. A plain click on a link it hands props to
 *  pushes the href with no document load, as a router's `useLinkProps` does;
 *  a modified click is the browser's. `at` is the href it last pushed. */
function useRouter() {
  const [at, setAt] = useState<string>()
  const linkProps = (href: string): LinkProps => ({
    onClick(event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return
      event.preventDefault()
      history.pushState(null, '', href)
      setAt(href)
    },
  })
  return { at, linkProps }
}

const PAGES = [
  { href: '?to=research', label: 'Research' },
  { href: '?to=blog', label: 'Blog' },
  { href: '?to=about', label: 'About' },
]

export function RoutedNav() {
  const { at, linkProps } = useRouter()
  return (
    <Nav
      links={PAGES.map((page) => ({
        ...page,
        current: at === page.href,
        linkProps: linkProps(page.href),
      }))}
    />
  )
}

export function RoutedHeader() {
  const { linkProps } = useRouter()
  return <Header homeHref="?to=home" homeLinkProps={linkProps('?to=home')} />
}

export function RoutedPageHeader() {
  const { linkProps } = useRouter()
  return (
    <PageHeader
      level={2}
      title="Severe toxicity by genotype"
      breadcrumb={[
        { href: '?to=studies', label: 'Studies' },
        { href: '?to=tasks', label: 'Tasks' },
      ].map((crumb) => ({ ...crumb, linkProps: linkProps(crumb.href) }))}
    />
  )
}

export function RoutedNotFound() {
  const { linkProps } = useRouter()
  return <NotFound homeHref="?to=home" homeLinkProps={linkProps('?to=home')} />
}
