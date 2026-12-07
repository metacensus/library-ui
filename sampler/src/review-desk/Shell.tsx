import { Header, Rail, SectionShell } from '@metacensus/library-ui'
import { Outlet, useLocation } from '@tanstack/react-router'
import { useHref } from './href'

const SECTIONS = [
  { to: '/topics', label: 'Topics' },
  { to: '/people', label: 'People' },
  { to: '/settings', label: 'Settings' },
] as const

export default function Shell() {
  const href = useHref()
  const path = useLocation({ select: (location) => location.pathname })
  return (
    <>
      <Header
        homeHref={href({ to: '/topics' })}
        nav={<span className="review-desk-name">Review desk</span>}
      />
      <SectionShell
        rail={
          <Rail
            sections={SECTIONS.map(({ to, label }) => ({
              href: href({ to }),
              label,
              current: path === to || path.startsWith(`${to}/`),
            }))}
          />
        }
      >
        <Outlet />
      </SectionShell>
    </>
  )
}
