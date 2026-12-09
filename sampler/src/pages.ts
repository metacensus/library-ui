/// <reference types="vite/client" />

import { FAMILIES, FAMILY_OF } from '@metacensus/library-ui/families'

/** The page file name an element's published name gives, in kebab case: a
 *  path prefix dropped before a capital, kept before a lowercase binding, so
 *  `organization/organizationJsonLd` stays apart from `OrganizationJsonLd`. */
export const slug = (name: string) =>
  name
    .replace(/^[^/]+\/(?=[A-Z])/, '')
    .replace(/[./_]/g, '-')
    .replace(/(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/g, '-')
    .toLowerCase()

/** The element whose page a file name, less `.astro`, is. */
export const elementOf = (file: string) =>
  Object.keys(FAMILY_OF).find((name) => slug(name) === file)

/** Each family in `FAMILIES` order, holding its elements by name. */
export const byFamily = <T extends { element: string }>(elements: T[]) =>
  FAMILIES.map((family) => ({
    ...family,
    elements: elements
      .filter(({ element }) => FAMILY_OF[element] === family.id)
      .sort((a, b) => a.element.localeCompare(b.element)),
  }))

/** A page's one-line `export const <name> = '…'`, read from its source, so an
 *  index lists the page without importing it, or its styles with it. */
export const exported = (source: string, name: string) =>
  source.match(
    new RegExp(String.raw`^export const ${name} =\s*(['"])([^\\\n]*?)\1`, 'm'),
  )?.[2]

/** The names in a page's `export const shows = ['…', …]`, read from its source. */
export const listed = (source: string) =>
  [
    ...(/^export const shows = \[([^\]]*)\]/m.exec(source)?.[1] ?? '').matchAll(
      /'([^']+)'/g,
    ),
  ].map(([, name]) => name!)
