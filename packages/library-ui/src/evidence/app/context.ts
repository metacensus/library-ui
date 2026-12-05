import { createContext } from 'react'
import type { Landing } from '../pdf/source.js'

/** A ref a person activated, handed to the layout it sits in. */
export type Opening = {
  subject: string
  /** The ref's name: its words, or its `label`. */
  name: string
  /** The ref's summary, in its own words. */
  summary: string
  /** Where focus returns when what opened closes. */
  element: HTMLElement
}

/** What a layout tells the SourceRefs and Backlinks inside it. */
export type Layout = {
  /** Their default `onOpen`. */
  open: (opening: Opening) => void
  /** The subject open there: its refs carry `aria-current`. */
  current?: string
  /** What its reader found in the file in hand, to lower a place's badge. */
  landed?: (place: string) => Landing | undefined
}

export const LayoutContext = createContext<Layout | undefined>(undefined)
