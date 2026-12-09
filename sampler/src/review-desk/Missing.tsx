import { NotFound } from '@metacensus/library-ui'
import { useLinkProps } from '@tanstack/react-router'
import { link } from './link'
import Screen from './Screen'

export default function Missing() {
  const topics = link(useLinkProps({ to: '/topics' }))
  return (
    <Screen id="missing">
      <NotFound
        homeHref={topics.href}
        homeLinkProps={topics.linkProps}
        homeLabel="Go to Topics"
        title="Screen not found"
      >
        <p>Review desk has no screen at this address.</p>
      </NotFound>
    </Screen>
  )
}
