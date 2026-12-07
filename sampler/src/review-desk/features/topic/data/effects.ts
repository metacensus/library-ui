import type { Paper } from '../../../server/model'
import type { PaperReadings, Reading } from './readings'

/** One paper's odds ratio and its 95% interval, all above 0. */
export type Effect = { paper: Paper; ratio: number; low: number; high: number }

const number = (reading?: Reading) => {
  const n = Number(reading?.value?.replace(/,/g, ''))
  return Number.isFinite(n) ? n : NaN
}

/** The papers whose odds ratio and interval are agreed, and for each of the
 *  rest why not. */
export function effectsOf(rows: PaperReadings[]) {
  const effects: Effect[] = []
  const left: {
    paper: Paper
    reason: 'in dispute' | 'not extracted' | 'not a number above 0'
  }[] = []
  for (const { paper, readings } of rows) {
    const all = [
      readings['odds-ratio'],
      readings['ci-low'],
      readings['ci-high'],
    ]
    const [ratio, low, high] = all.map(number) as [number, number, number]
    if (all.every(Boolean) && [ratio, low, high].every((n) => n > 0)) {
      effects.push({ paper, ratio, low, high })
    } else {
      left.push({
        paper,
        reason: all.some((r) => r?.value === null)
          ? 'in dispute'
          : all.every(Boolean)
            ? 'not a number above 0'
            : 'not extracted',
      })
    }
  }
  return { effects, left }
}
