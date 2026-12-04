import { createElement, useLayoutEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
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

/** Renders `children`, calling `committed` once React commits them. */
function Committed({
  children,
  committed,
}: {
  children: ReactNode
  committed: () => void
}) {
  useLayoutEffect(committed)
  return children
}

const harness = {
  ui,
  pdf,
  documents,
  ink,
  pdfjs: () => import('pdfjs-dist'),
  h: createElement,
  /** Renders `node`, resolving once React commits it: `root.render` only
   *  schedules the render, and WebKit can run the next evaluate first. It
   *  rejects on an uncaught render error. A Suspense boundary inside `node`
   *  resolves it on its fallback, and of several mounts not awaited, only the
   *  latest settles. */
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
