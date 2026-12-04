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

const root = createRoot(document.getElementById('root')!)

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
   *  schedules the render, and WebKit can run the next evaluate first. */
  mount: (node: ReactNode) =>
    new Promise<void>((committed) =>
      root.render(createElement(Committed, { committed, children: node })),
    ),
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
