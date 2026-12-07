import { NotFound } from '@metacensus/library-ui'
import { useHref } from './href'
import Screen from './Screen'

export default function Missing() {
  const href = useHref()
  return (
    <Screen id="missing">
      <NotFound
        homeHref={href({ to: '/topics' })}
        homeLabel="Go to Topics"
        title="Screen not found"
      >
        <p>Review desk has no screen at this address.</p>
      </NotFound>
    </Screen>
  )
}
