import { Odometer } from '../motion/Odometer.js'

/** Words holding counts, each run of digits rolled by an Odometer as it
 *  changes, its leading zeros kept, so a grouped "1,024" reads whole.
 *  Internal. */
export const rolled = (text: string, locale?: string) =>
  text
    .split(/(\d+)/)
    .map((part, i) =>
      i % 2 ? (
        <Odometer
          key={i}
          value={Number(part)}
          locale={locale}
          format={{ useGrouping: false, minimumIntegerDigits: part.length }}
        />
      ) : (
        part
      ),
    )
