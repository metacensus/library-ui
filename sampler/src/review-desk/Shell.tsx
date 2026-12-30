import {
  Button,
  counted,
  Header,
  KeyControl,
  PersonMark,
  Rail,
  SectionShell,
} from '@metacensus/library-ui'
import { useQuery } from '@tanstack/react-query'
import {
  Outlet,
  useLinkProps,
  useLocation,
  useRouterState,
} from '@tanstack/react-router'
import { useState } from 'react'
import { workQuery } from './features/work/data/work'
import { link } from './link'
import { meQuery } from './server/people'

/** Whether the first screen has loaded: until then the shell asks the server
 *  nothing, so the screen's own request is the first it answers. */
function useFirstLoaded() {
  const idle = useRouterState({ select: (s) => s.status === 'idle' })
  const [loaded, setLoaded] = useState(false)
  if (idle && !loaded) setLoaded(true)
  return loaded || idle
}

export default function Shell() {
  const path = useLocation({ select: (location) => location.pathname })
  const enabled = useFirstLoaded()
  const { data: me } = useQuery({ ...meQuery, enabled })
  const { data: work } = useQuery({ ...workQuery, enabled })
  const home = link(useLinkProps({ to: '/work' }))
  const steps = work?.steps.length
  const section = (to: string, label: string) => ({
    label,
    current: path === to || path.startsWith(`${to}/`),
  })
  return (
    <>
      <Header
        homeHref={home.href}
        homeLinkProps={home.linkProps}
        nav={<span className="review-desk-name">Review desk</span>}
        actions={
          <>
            {me && (
              <span className="review-desk-me">
                <PersonMark name={me.name} size="compact" aria-hidden />
                <span className="review-desk-me-words">You are {me.name}</span>
              </span>
            )}
            <Button variant="text" href="/">
              Back to the Sampler
            </Button>
          </>
        }
      />
      <SectionShell
        rail={
          <Rail
            sections={[
              {
                ...home,
                ...section('/work', 'Your work'),
                count: steps,
                countLabel:
                  steps === undefined ? undefined : counted(steps, 'next step'),
              },
              {
                ...link(useLinkProps({ to: '/topics' })),
                ...section('/topics', 'Topics'),
              },
              {
                ...link(useLinkProps({ to: '/people' })),
                ...section('/people', 'People'),
              },
            ]}
            footerSections={[
              {
                ...link(useLinkProps({ to: '/settings' })),
                ...section('/settings', 'Settings'),
              },
            ]}
          />
        }
      >
        <Outlet />
      </SectionShell>
      <KeyControl state="ready" href="/key-control" />
    </>
  )
}
