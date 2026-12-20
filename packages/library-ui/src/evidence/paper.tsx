import { createContext, useContext, useMemo, type ReactNode } from 'react'

/** A paper as PaperRef reads it; the contract's Publication assigns to it. */
export type PaperRefPaper = {
  /** One id, one paper. */
  id: string
  /** As the provider dates it: "2021 Mar 4", "Spring 2020". */
  published: string
  /** In the provider's order; the first with any name leads. */
  authors: readonly { family: string; given: string; literal: string }[]
  title?: string
  journal?: string
  /** `scheme` as DataCite names it, any case: DOI, PMID, PMCID, arXiv, ISBN, Handle. */
  identifiers?: readonly { scheme: string; value: string }[]
}

export type PaperNameWords = {
  /** In the year's place when `published` holds none. */
  noYearLabel?: string
  /** In the author's place with neither an author nor a title. */
  untitledLabel?: string
}

/** The year is the first run of exactly four digits: "Spring 2020" is 2020,
 *  "2019 Dec-2020 Jan" 2019. */
const YEAR = /(?<!\d)\d{4}(?!\d)/

/** The unlettered parts of a paper's name: its year, or none, and who wrote it. */
function parts(
  paper: PaperRefPaper,
  untitledLabel: string,
): [year: string | undefined, author: string] {
  const year = YEAR.exec(paper.published)?.[0]
  const lead = paper.authors.find((a) => a.family || a.literal || a.given)
  if (lead) return [year, lead.family || lead.literal || lead.given]
  // With no author, the title's first words take the author's place, as APA
  // puts the title there.
  const words = paper.title?.trim().split(/\s+/).filter(Boolean) ?? []
  if (!words.length) return [year, untitledLabel]
  return [year, words.slice(0, 3).join(' ') + (words.length > 3 ? '…' : '')]
}

/** 0 is a, 25 z, 26 aa. */
const letter = (i: number): string =>
  (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') +
  String.fromCharCode(97 + (i % 26))

/** Names each paper "2023 Smith", lettered "2023a" where two of `papers` read alike, in their order; a paper outside `papers` is named unlettered. */
export function paperNamer(
  papers: readonly PaperRefPaper[],
  { noYearLabel = 'n.d.', untitledLabel = 'Untitled' }: PaperNameWords = {},
): (paper: PaperRefPaper) => string {
  // A non-breaking space keeps the year from ending a line alone.
  const name = (year: string | undefined, author: string, mark = '') =>
    `${year ? year + mark : noYearLabel + (mark && '-' + mark)}\u00a0${author}`
  // An id given twice keeps its first copy, so papers appended after a
  // topic's never rename one of the topic's.
  const first = new Map<string, PaperRefPaper>()
  for (const paper of papers)
    if (!first.has(paper.id)) first.set(paper.id, paper)
  const alike = new Map<string, [PaperRefPaper, ReturnType<typeof parts>][]>()
  for (const paper of first.values()) {
    const at = parts(paper, untitledLabel)
    const key = name(...at).toLowerCase()
    alike.set(key, [...(alike.get(key) ?? []), [paper, at]])
  }
  const names = new Map<string, string>()
  for (const group of alike.values())
    group.forEach(([paper, at], i) =>
      names.set(paper.id, name(...at, group.length > 1 ? letter(i) : '')),
    )
  return (paper) => names.get(paper.id) ?? name(...parts(paper, untitledLabel))
}

const Names = createContext(paperNamer([]))

/** Holds `paperNamer(papers, words)` for every PaperRef and usePaperName below it. */
export function PaperNames({
  papers,
  noYearLabel,
  untitledLabel,
  children,
}: PaperNameWords & { papers: readonly PaperRefPaper[]; children: ReactNode }) {
  const namer = useMemo(
    () => paperNamer(papers, { noYearLabel, untitledLabel }),
    [papers, noYearLabel, untitledLabel],
  )
  return <Names.Provider value={namer}>{children}</Names.Provider>
}

/** The namer PaperNames holds; outside one, names unlettered. */
export function usePaperName(): (paper: PaperRefPaper) => string {
  return useContext(Names)
}
