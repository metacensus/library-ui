/// <reference types="vite/client" />

import pkg from '@metacensus/library-ui/package.json' with { type: 'json' }
import { byFamily, elementOf } from '../pages'

// The glob is lazy, so the catalogue reads the pages' names without importing
// the pages that render it.
const files = Object.keys(import.meta.glob('../pages/*.astro')).map((path) =>
  path.slice('../pages/'.length, -'.astro'.length),
)

/** Each family in `FAMILIES` order, holding its pages by element name: the
 *  home's order. */
export const FAMILY_PAGES = byFamily(
  files.flatMap((file) => {
    const element = elementOf(file)
    return element ? [{ element, href: `/${file}` }] : []
  }),
)

/** Every page in the home's order, across family edges. */
export const PAGES = FAMILY_PAGES.flatMap(({ name, elements }) =>
  elements.map((page) => ({ ...page, family: name })),
)

const EXPORTS = new Set(Object.keys(pkg.exports))
const binding = /^[A-Za-z_$][\w$]*$/

/** The lines that import `shows` from `@metacensus/library-ui`: a bare name
 *  from the root, `<entry>/<name>` from that entry, a stylesheet for its
 *  effect. A name the package exports no such way, such as a mark's svg or
 *  an Astro component, is left out. */
export function importLines(shows: string[]) {
  const named = new Map<string, string[]>()
  const sheets: string[] = []
  for (const name of shows) {
    const at = name.lastIndexOf('/')
    const [entry, local] = [name.slice(0, Math.max(at, 0)), name.slice(at + 1)]
    if (name.endsWith('.css') && EXPORTS.has(`./${name}`)) sheets.push(name)
    else if (binding.test(local) && (!entry || EXPORTS.has(`./${entry}`)))
      named.set(entry, [...(named.get(entry) ?? []), local])
  }
  return [
    ...[...named].map(
      ([entry, names]) =>
        `import { ${names.join(', ')} } from '${pkg.name}${entry && `/${entry}`}'`,
    ),
    ...sheets.map((sheet) => `import '${pkg.name}/${sheet}'`),
  ]
}

/** A props line split at each top-level `;`: one outside quotes and every
 *  bracket. An apostrophe inside a word opens no quote, and the `>` of `=>`
 *  closes no bracket. */
export function splitProps(props: string) {
  const parts: string[] = []
  let [depth, quote, start] = [0, '', 0]
  for (let i = 0; i < props.length; i++) {
    const [c, before] = [props[i]!, props[i - 1] ?? ' ']
    if (quote) {
      if (c === quote) quote = ''
    } else if (`'"\``.includes(c) && !/\w/.test(before)) quote = c
    else if ('({[<'.includes(c)) depth++
    else if (')}]'.includes(c) || (c === '>' && before !== '=')) depth--
    else if (c === ';' && depth === 0) {
      parts.push(props.slice(start, i))
      start = i + 1
    }
  }
  parts.push(props.slice(start))
  return parts.map((part) => part.trim()).filter(Boolean)
}
