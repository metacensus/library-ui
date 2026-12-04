import { expect, test } from '@playwright/test'
import * as ui from '@metacensus/library-ui'

const LOCALES = ['en-GB', 'de-DE', 'ja-JP']
const NUMBERS = [0, 0.5, 1234.5, 1234567.891, -0.0005, 0.30000000000000004]
const DATES = ['1999-12-31', '2026-01-01', '2026-03-04', '2026-09-09']

/** What each scale writes for each locale, number and date. It runs here, under
 *  Node, and by its source in the page, under each engine, so it names nothing
 *  outside its arguments. */
const written = (scales: typeof ui) =>
  LOCALES.map((locale) => {
    const day = (iso: string) => new Date(`${iso}T00:00:00Z`)
    const linear = scales.scaleLinear([0, 1], [0, 1], { locale })
    const log = scales.scaleLog([1, 10], [0, 1], { locale })
    const time = scales.scaleTime(
      [day('2026-01-01'), day('2026-12-31')],
      [0, 1],
      {
        locale,
      },
    )
    return {
      linear: NUMBERS.map((n) => linear.format(n)),
      log: NUMBERS.map((n) => log.format(Math.abs(n))),
      time: DATES.map((d) => time.format(day(d))),
    }
  })

test('format gives the strings Node does for each locale, in this engine', async ({
  page,
}) => {
  await page.goto('/')
  const inPage = await page.evaluate(
    ([source, locales, numbers, dates]) =>
      new Function(
        'scales',
        'LOCALES',
        'NUMBERS',
        'DATES',
        `return (${source})(scales)`,
      )(window.harness.ui, locales, numbers, dates),
    [written.toString(), LOCALES, NUMBERS, DATES] as const,
  )
  expect(inPage).toEqual(written(ui))
  expect(inPage[0]!.linear[3]).toBe('1,234,567.891')
  expect(inPage[1]!.time[2]).toBe('04.03.2026')
})
