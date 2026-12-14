import { Header, KeyControl, Rail, SectionShell } from '@metacensus/library-ui'
import { Outlet, useLinkProps, useLocation } from '@tanstack/react-router'
import { link } from './link'

export default function Shell() {
  const path = useLocation({ select: (location) => location.pathname })
  const topics = link(useLinkProps({ to: '/topics' }))
  const sections = [
    { ...topics, label: 'Topics', to: '/topics' },
    {
      ...link(useLinkProps({ to: '/people' })),
      label: 'People',
      to: '/people',
    },
    {
      ...link(useLinkProps({ to: '/settings' })),
      label: 'Settings',
      to: '/settings',
    },
  ]
  return (
    <>
      <Header
        homeHref={topics.href}
        homeLinkProps={topics.linkProps}
        nav={<span className="review-desk-name">Review desk</span>}
      />
      <SectionShell
        rail={
          <Rail
            sections={sections.map(({ to, ...section }) => ({
              ...section,
              current: path === to || path.startsWith(`${to}/`),
            }))}
          />
        }
      >
        <Outlet />
      </SectionShell>
      <KeyControl state="ready" href="/key-control" />
    </>
  )
}
