import { Button, ErrorState } from '@metacensus/library-ui'
import {
  useLinkProps,
  useRouter,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { link } from './link'
import Screen from './Screen'

/** A route whose loader failed, inside the shell, saying why: retry runs the
 *  loaders again, pending until they settle, and the person's work is the
 *  way on. */
export default function Failed({ error }: ErrorComponentProps) {
  const router = useRouter()
  const work = link(useLinkProps({ to: '/work' }))
  return (
    <Screen id="failed">
      <ErrorState
        title="This screen did not load"
        onRetry={() => router.invalidate()}
        secondaryAction={
          <Button variant="text" {...work.linkProps} href={work.href}>
            Go to your work
          </Button>
        }
      >
        {error instanceof Error ? error.message : String(error)}
      </ErrorState>
    </Screen>
  )
}
