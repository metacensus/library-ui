const timeOf = (record: { recorded?: string }): number => {
  const time = Date.parse(record.recorded ?? '')
  return Number.isNaN(time) ? -Infinity : time
}

/** The record most recently `recorded`, the first listed of a tie, else
 *  null with none. A record with no readable time ranks last, so a topic's
 *  latest run is never one that has none while another has. The contract's
 *  Run satisfies it. */
export function latestRecorded<T extends { recorded?: string }>(
  records: readonly T[],
): T | null {
  return records.reduce<T | null>(
    (latest, record) =>
      latest === null || timeOf(record) > timeOf(latest) ? record : latest,
    null,
  )
}
