/// <reference types="vite/client" />

// The sampler's pages, read from each page's `shows`: the PDF reader first,
// then the rest by name. The layout's nav and footer and the index read it.

type Page = { name: string; label: string; href: string; shows: string[] }

const LABELS: Record<string, string> = { pdf: 'PDF reader', css: 'CSS' }

export const pages: Page[] = Object.entries(
  import.meta.glob<{ shows: string[] }>('./pages/*.astro', { eager: true }),
)
  .map(([path, page]) => {
    const name = path.slice('./pages/'.length, -'.astro'.length)
    return {
      name,
      label: LABELS[name] ?? name.charAt(0).toUpperCase() + name.slice(1),
      href: `/${name}`,
      shows: page.shows,
    }
  })
  .filter(({ name }) => name !== 'index')
  .sort(
    (a, b) =>
      Number(b.name === 'pdf') - Number(a.name === 'pdf') ||
      a.name.localeCompare(b.name),
  )
