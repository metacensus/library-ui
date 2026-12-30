import { createElement, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { setInteractionModality } from 'react-aria-components'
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

const rootElement = document.getElementById('root')!
const newRoot = () =>
  createRoot(rootElement, {
    // React unmounts the root on an uncaught render error, so the mount never
    // commits: it rejects instead, and the error is still reported as React's
    // default does.
    onUncaughtError: (error) => {
      reportError(error)
      failed?.(error)
    },
  })
let root = newRoot()

/** The listeners added to the document since the page loaded, such as
 *  `displayScript`'s, which `reset` removes. The window's are left: Playwright
 *  adds its own there. */
const listening: Parameters<typeof document.addEventListener>[] = []
const listen = document.addEventListener.bind(document)
document.addEventListener = (...args: Parameters<typeof listen>) => {
  listening.push(args)
  listen(...args)
}

/** The page as it loaded, which `reset` returns it to. */
const loaded = {
  url: location.href,
  title: document.title,
  nodes: new Set([...document.head.childNodes, ...document.body.childNodes]),
  attributes: [document.documentElement, document.body, rootElement].map(
    (el) =>
      [el, [...el.attributes].map((a) => [a.name, a.value] as const)] as const,
  ),
}

/** The buttons `reset` leaves for Tab to move focus between. */
let probes: HTMLButtonElement[] = []

/** Returns the page to how it loaded, as far as a spec reaches it: the tree
 *  unmounted, what the spec added to `<head>` and `<body>` removed, the
 *  attributes of `<html>`, `<body>` and the root put back, the listeners added
 *  to the document removed, the animations left cancelled, storage cleared,
 *  the selection, scroll and address as they loaded, and focus left for
 *  `settle`. It keeps React Aria's live announcer, whose node the module
 *  holds, emptied. */
function reset() {
  root.unmount()
  failed = undefined
  for (const args of listening.splice(0)) document.removeEventListener(...args)
  for (const parent of [document.head, document.body])
    for (const node of [...parent.childNodes])
      if (loaded.nodes.has(node)) continue
      else if (node instanceof HTMLElement && node.dataset.liveAnnouncer)
        for (const region of node.children) region.replaceChildren()
      else node.remove()
  for (const [el, attributes] of loaded.attributes) {
    for (const name of el.getAttributeNames()) el.removeAttribute(name)
    for (const [name, value] of attributes) el.setAttribute(name, value)
  }
  rootElement.replaceChildren()
  for (const animation of document.getAnimations()) animation.cancel()
  root = newRoot()
  document.title = loaded.title
  document.adoptedStyleSheets = []
  violations.length = 0
  delete (window as Partial<Window>).calls
  localStorage.clear()
  sessionStorage.clear()
  history.replaceState(null, '', loaded.url)
  getSelection()?.removeAllRanges()
  scrollTo(0, 0)
  // Focus starts on the first of two buttons at the top of the page, for the
  // caller to press Tab and then `settle`: a focus moved by a key is what a
  // page no one has clicked shows a script's focus as.
  probes = [0, 1].map(() => document.createElement('button'))
  document.body.prepend(...probes)
  probes[0]!.focus()
}

/** Ends `reset` once Tab has moved focus between its buttons: removes them,
 *  which leaves the next Tab starting from the top of the page, and unsets
 *  React Aria's input modality, as it loads. Tab's focus, a focus with a key
 *  before it, has cleared React Aria's record of one. */
function settle() {
  for (const probe of probes.splice(0)) probe.remove()
  setInteractionModality(null as never)
}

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
  reset,
  settle,
}

declare global {
  interface Window {
    harness: typeof harness
    /** Callbacks a spec logs. */
    calls: unknown[][]
  }
}
window.harness = harness
