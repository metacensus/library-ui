/**
 * The families every element sits in, in import order: an element's family is
 * its directory, `src/<id>/`, and it imports only from its own family or one
 * listed before it.
 */
export const FAMILIES = [
  {
    id: 'foundations',
    name: 'Foundations',
    holds: 'The helpers and primitives every other family builds on.',
  },
  {
    id: 'brand',
    name: 'Brand',
    holds: "The marks, the organization's facts and the site's links.",
  },
  {
    id: 'controls',
    name: 'Controls',
    holds: 'What a reader presses, types into or chooses with.',
  },
  {
    id: 'surfaces',
    name: 'Surfaces and overlays',
    holds: 'What holds content: cards, chips and the panels that float.',
  },
  {
    id: 'feedback',
    name: 'Feedback',
    holds:
      'What says how things stand: notices and loading, empty and error states.',
  },
  {
    id: 'navigation',
    name: 'Navigation and layout',
    holds: "The page's chrome and the reader's display and citation tools.",
  },
  {
    id: 'records',
    name: 'Records',
    holds: 'Structured data about a thing or a person: lists, tables, cards.',
  },
  {
    id: 'evidence',
    name: 'Evidence',
    holds: 'Source documents, read and anchored to.',
  },
] as const satisfies readonly { id: string; name: string; holds: string }[]

/** A family's id, the name of its directory. */
export type Family = (typeof FAMILIES)[number]['id']
