import { NotFound } from '@metacensus/library-ui'
import { useHref } from './href'

export default function Missing() {
  const href = useHref()
  return (
    <NotFound
      homeHref={href({ to: '/topics' })}
      homeLabel="Go to Topics"
      title="Screen not found"
    >
      <p>Review desk has no screen at this address.</p>
    </NotFound>
  )
}
