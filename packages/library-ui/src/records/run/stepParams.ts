/** A step as stepParamsChanged reads it; the contract's AnalysisStep assigns
 *  to it. Only each param's `name` and `value` are read. It is structural
 *  because library-ui imports no contract package. */
export type StepParamsStep = {
  params: readonly { name: string; value: unknown }[]
}

const same = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  return (
    ka.length === kb.length &&
    ka.every(
      (k) =>
        Object.hasOwn(b, k) &&
        same(
          (a as Record<string, unknown>)[k],
          (b as Record<string, unknown>)[k],
        ),
    )
  )
}

/** The names of the params an analysis step's change set: those whose value
 *  differs between `before` and `after`, and those added or removed, in the
 *  order the later step lists them (a removed param follows, in the earlier
 *  step's order). A step added or removed returns every param's name; two
 *  identical steps return none. */
export function stepParamsChanged(
  before?: StepParamsStep,
  after?: StepParamsStep,
): string[] {
  const was = new Map((before?.params ?? []).map((p) => [p.name, p.value]))
  const names: string[] = []
  const seen = new Set<string>()
  for (const p of after?.params ?? []) {
    seen.add(p.name)
    if (!was.has(p.name) || !same(was.get(p.name), p.value)) names.push(p.name)
  }
  for (const p of before?.params ?? [])
    if (!seen.has(p.name)) names.push(p.name)
  return names
}
