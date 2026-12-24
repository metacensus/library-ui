/** The sampler's element finder, shared by the home's bar and the catalogue's
 *  nav: a query's words, whether a text holds them all, and the keys a find
 *  field answers. A plain module, so it needs no island. */

/** The words of a query, lowercased. */
export const words = (query: string) =>
  query.toLowerCase().split(/\s+/).filter(Boolean)

/** Whether `text` holds every one of `terms`. */
export const matches = (text: string, terms: string[]) => {
  const lower = text.toLowerCase()
  return terms.every((term) => lower.includes(term))
}

const escaped = (term: string) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Rewrites `element`'s text, as first rendered, with each of `terms` it
 *  holds in a `<mark>`; no terms restores it. */
export function mark(element: HTMLElement, terms: string[]) {
  const text = (element.dataset.text ??= element.textContent ?? '')
  if (!terms.length) {
    element.textContent = text
    return
  }
  const pattern = new RegExp(`(${terms.map(escaped).join('|')})`, 'gi')
  element.replaceChildren(
    ...text.split(pattern).map((part, i) => {
      if (i % 2 === 0) return part
      const hit = document.createElement('mark')
      hit.textContent = part
      return hit
    }),
  )
}

/** Wires a find field's keys: `/` alone, anywhere but another field, focuses
 *  it, Escape empties it, and Enter on a query opens `first()`, the first
 *  match. */
export function answer(
  input: HTMLInputElement,
  {
    clear,
    first,
  }: { clear: () => void; first: () => HTMLAnchorElement | null },
) {
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.defaultPrevented) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const target = event.target as HTMLElement
    if (target.closest('input, textarea, select, [contenteditable]')) return
    event.preventDefault()
    input.focus()
  })
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && input.value) {
      event.preventDefault()
      clear()
    } else if (event.key === 'Enter' && input.value.trim()) {
      const link = first()
      if (link) location.assign(link.href)
    }
  })
}
