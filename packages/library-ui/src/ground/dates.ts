import { LOCALE } from './locale.js'

/** A day and month, "31 Dec", in UTC so that every reader of a record sees the
 *  same date. */
export const shortDate = (date: Date): string =>
  date.toLocaleDateString(LOCALE, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })

/** A day, month and year, "31 Dec 2025", in UTC so that every reader of a
 *  record sees the same date. */
export const longDate = (date: Date): string =>
  date.toLocaleDateString(LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
