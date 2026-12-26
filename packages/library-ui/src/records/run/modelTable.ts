import type { RunTerms, RunValue } from './terms.js'

/** A result row as modelTable reads it; the contract's ResultRow assigns to it. */
export type ModelTableRow = {
  id: string
  cells: readonly { field: string; values: readonly RunValue[] }[]
}

/** A study as modelTable reads it; the contract's AnalysisComparability
 *  study assigns to it. */
export type ModelTableStudy = {
  paperId: string
  exposedRowId: string
  comparatorRowId: string
}

/** The fields of a row that hold an arm's events and total; the contract's
 *  AnalysisCounts assigns to it. */
export type ModelTableCounts = { events: string; total: string }

/** One arm as the model reads it. A value is `undefined` where the arm's row
 *  is not held or its cell has nothing printed: missing, never zero. */
export type ModelTableArm = {
  rowId: string
  events: string | undefined
  total: string | undefined
}

/** One study of the table an analysis runs on. */
export type ModelTableStudyRow = {
  paperId: string
  exposed: ModelTableArm
  comparator: ModelTableArm
}

/** The table an analysis runs on: a row per study, in the studies' order,
 *  with each arm's events and total as `terms` prints them and the ids of the
 *  rows they were read from. `rows` holds the run's result rows by id. */
export function modelTable(input: {
  studies: readonly ModelTableStudy[]
  rows: ReadonlyMap<string, ModelTableRow>
  counts: ModelTableCounts
  terms: RunTerms
}): ModelTableStudyRow[] {
  const { rows, counts, terms } = input
  const read = (
    row: ModelTableRow | undefined,
    field: string,
  ): string | undefined => {
    const values = (
      row?.cells.find((c) => c.field === field)?.values ?? []
    ).filter((v) => v.kind !== 'Missing' && v.kind !== 'Unspecified')
    const [only] = values
    if (values.length !== 1 || !only) return undefined
    const printed = terms.value(only).trim()
    return printed === '' ? undefined : printed
  }
  const arm = (rowId: string): ModelTableArm => {
    const row = rows.get(rowId)
    return {
      rowId,
      events: read(row, counts.events),
      total: read(row, counts.total),
    }
  }
  return input.studies.map((s) => ({
    paperId: s.paperId,
    exposed: arm(s.exposedRowId),
    comparator: arm(s.comparatorRowId),
  }))
}
