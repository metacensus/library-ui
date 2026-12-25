import { createElement, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import * as query from '@tanstack/react-query'
import * as router from '@tanstack/react-router'
import * as plugin from '../packages/library-ui/src/layout/plugin/index.js'
import * as ui from '../packages/library-ui/src/index.js'
import * as documents from '../packages/library-ui/src/evidence/app/pdf/document.js'
import * as pdf from '../packages/library-ui/src/evidence/app/pdf/index.js'
import * as ink from './ink.js'
import '../packages/library-ui/src/css/tokens.css'
import '../packages/library-ui/src/css/styles.css'
import '../packages/library-ui/src/css/pdf.css'

const violations: string[] = []
document.addEventListener('securitypolicyviolation', (e) =>
  violations.push(`${e.effectiveDirective} ${e.blockedURI}`),
)

/** Rejects the latest mount's promise. */
let failed: ((error: unknown) => void) | undefined

const root = createRoot(document.getElementById('root')!, {
  // React unmounts the root on an uncaught render error, so the mount never
  // commits: it rejects instead, and the error is still reported as React's
  // default does.
  onUncaughtError: (error) => {
    reportError(error)
    failed?.(error)
  },
})

/** Renders `children`, calling `committed` once their effects have run: a
 *  parent's effects run after its children's. */
function Committed({
  children,
  committed,
}: {
  children: ReactNode
  committed: () => void
}) {
  useEffect(committed)
  return children
}

const harness = {
  ui,
  pdf,
  plugin,
  query,
  router,
  documents,
  ink,
  pdfjs: () => import('pdfjs-dist'),
  h: createElement,
  /** Renders `node`, resolving once React commits it and runs its effects:
   *  `root.render` only schedules the render, and WebKit can run the next
   *  evaluate before it, or before an effect adds a listener, as React Aria's
   *  focus-visible tracking does. It rejects on an uncaught render error. A
   *  Suspense boundary inside `node` resolves it on its fallback, and of
   *  several mounts not awaited, only the latest settles. */
  mount: (node: ReactNode) =>
    new Promise<void>((resolve, reject) => {
      failed = reject
      const committed = () => {
        if (failed === reject) failed = undefined
        resolve()
      }
      root.render(createElement(Committed, { committed, children: node }))
    }),
  violations,
}

declare global {
  interface Window {
    harness: typeof harness
    /** Callbacks a spec logs. */
    calls: unknown[][]
  }
}
window.harness = harness
