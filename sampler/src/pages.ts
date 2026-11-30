/// <reference types="vite/client" />

// The sampler's pages, from their file names alone: the PDF reader first,
// then the rest by name. The glob is lazy, so the layout can read this
// without importing the pages that import the layout.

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
