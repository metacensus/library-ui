/// <reference types="vite/client" />

// The glob is lazy, so the layout can read this without importing the pages
// that import the layout.

type Page = { name: string; label: string; href: string }

const LABELS: Record<string, string> = { pdf: 'PDF reader', css: 'CSS' }

export const pages: Page[] = Object.keys(import.meta.glob('./pages/*.astro'))
  .map((path) => path.slice('./pages/'.length, -'.astro'.length))
  .filter((name) => name !== 'index')
  .sort(
    (a, b) => Number(b === 'pdf') - Number(a === 'pdf') || a.localeCompare(b),
  )
  .map((name) => ({
    name,
    label: LABELS[name] ?? name.charAt(0).toUpperCase() + name.slice(1),
    href: `/${name}`,
  }))

export type Mode = 'Catalogue' | 'Pretend app' | 'Sketch'

/** The modes in banner order, each with the page that opens it. */
export const modes: { mode: Mode; href: string; means: string }[] = [
  {
    mode: 'Catalogue',
    href: '/',
    means: 'Every library-ui element, one page each.',
  },
  {
    mode: 'Pretend app',
    href: '/apps/',
    means: 'Fictional data: nothing is saved or sent.',
  },
  {
    mode: 'Sketch',
    href: '/sketches/',
    means:
      'A proposal to critique, not a shipped element: its data is fictional, and nothing saves or links anywhere.',
  },
]

/** A page's mode comes from its path, so no page can forget or misstate it. */
export function modeOf(path: string): Mode {
  if (/^\/apps(\/|$)/.test(path)) return 'Pretend app'
  if (/^\/sketches(\/|$)/.test(path)) return 'Sketch'
  return 'Catalogue'
}
