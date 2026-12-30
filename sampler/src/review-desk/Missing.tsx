import { NotFound } from '@metacensus/library-ui'
import { useLinkProps } from '@tanstack/react-router'
import { link } from './link'
import Screen from './Screen'

export default function Missing() {
  const work = link(useLinkProps({ to: '/work' }))
  return (
    <Screen id="missing">
      <NotFound
        homeHref={work.href}
        homeLinkProps={work.linkProps}
        homeLabel="Go to your work"
        title="Screen not found"
      >
        <p>Review desk has no screen at this address.</p>
      </NotFound>
    </Screen>
  )
}
