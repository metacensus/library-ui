/** A call of the stats library's registry as sentenceOf reads it; the
 *  contract's AnalysisCall assigns to it. */
export type SentenceCall = {
  call: string
  reads: string
  params: readonly {
    name: string
    defaultValue: string
    refers: string
    unsetReads: string
    choices: readonly { value: string; reads: string }[]
  }[]
}

/** A step of a plan as sentenceOf reads it; the contract's AnalysisStep
 *  assigns to it. A param whose value is not a string cannot fill a brace. */
export type SentenceStep = {
  step: string
  call: string
  params: readonly { name: string; value: unknown }[]
}

/** One piece of a step's sentence, in reading order:
 *  - `text`: words to set as they are;
 *  - `step`: a reference to an earlier step of the plan, drawn as a chip;
 *    `position` is that step's place in the plan, counting from 1;
 *  - `value`: a filled value, `text` its words, `param` the parameter that
 *    chose them and `step` the step holding that parameter, so a mark can
 *    attach to it. A choice's words with braces of their own come as a run of
 *    pieces, the choice's own words as `value` pieces of its parameter. */
export type SentencePiece =
  | { kind: 'text'; text: string }
  | { kind: 'step'; step: string; position: number }
  | { kind: 'value'; step: string; param: string; text: string }

const BRACE = /\{([^{}]*)\}/g

type Out = SentencePiece[]

/** A step read as a sentence from its call's `reads`, each brace filled from
 *  the step, in the grammar of the contract's AnalysisCall.reads. A step whose
 *  braces cannot all fill (a call or parameter the registry lacks, a value
 *  outside a parameter's choices, a reference to no earlier step of its call,
 *  an unset parameter with neither default nor unset words, braces leading
 *  back to their own parameter) reads as its call: one `text` piece naming
 *  `step.call`. The sentence carries no closing full stop. */
export function sentenceOf(
  plan: readonly SentenceStep[],
  step: SentenceStep,
  calls: readonly SentenceCall[],
): SentencePiece[] {
  const byCall = new Map(calls.map((c) => [c.call, c]))
  const position = new Map(plan.map((s, i) => [s.step, i]))

  // The step of `call` that `id` names, when it comes before `holder`.
  const earlier = (
    id: string,
    call: string,
    holder: SentenceStep,
  ): SentenceStep | undefined => {
    const i = position.get(id)
    const at = position.get(holder.step)
    if (i === undefined || at === undefined || i >= at) return undefined
    const s = plan[i]
    return s?.call === call ? s : undefined
  }

  const fill = (
    text: string,
    owner: SentenceStep,
    reading: ReadonlySet<string>,
    out: Out,
    param?: string,
  ): boolean => {
    let last = 0
    const literal = (s: string) => {
      if (!s) return
      if (param === undefined) out.push({ kind: 'text', text: s })
      else out.push({ kind: 'value', step: owner.step, param, text: s })
    }
    for (const m of text.matchAll(BRACE)) {
      literal(text.slice(last, m.index))
      last = m.index + m[0].length
      if (!brace(m[1] ?? '', owner, reading, out)) return false
    }
    literal(text.slice(last))
    return true
  }

  // Reads the brace `path`, `p` or `p.q`, along `refers` from `owner`.
  const brace = (
    path: string,
    owner: SentenceStep,
    reading: ReadonlySet<string>,
    out: Out,
  ): boolean => {
    const names = path.split('.')
    let holder = owner
    for (const name of names.slice(0, -1)) {
      const param = byCall.get(holder.call)?.params.find((p) => p.name === name)
      const value = holder.params.find((p) => p.name === name)?.value
      if (!param?.refers || typeof value !== 'string') return false
      const next = earlier(value, param.refers, holder)
      if (!next) return false
      holder = next
    }
    const name = names[names.length - 1] ?? ''
    const call = byCall.get(holder.call)
    const param = call?.params.find((p) => p.name === name)
    if (!param) return false
    const key = `${holder.step}\0${name}`
    if (reading.has(key)) return false
    const set = holder.params.find((p) => p.name === name)?.value
    let value: string
    if (set !== undefined) {
      if (typeof set !== 'string') return false
      value = set
    } else if (param.defaultValue) {
      value = param.defaultValue
    } else if (param.unsetReads) {
      out.push({
        kind: 'value',
        step: holder.step,
        param: name,
        text: param.unsetReads,
      })
      return true
    } else return false

    if (param.refers) {
      const target = earlier(value, param.refers, holder)
      if (!target) return false
      out.push({
        kind: 'step',
        step: target.step,
        position: position.get(target.step)! + 1,
      })
      return true
    }
    if (param.choices.length === 0) {
      out.push({ kind: 'value', step: holder.step, param: name, text: value })
      return true
    }
    const choice = param.choices.find((c) => c.value === value)
    if (!choice) return false
    return fill(choice.reads, holder, new Set(reading).add(key), out, name)
  }

  const call = byCall.get(step.call)
  const out: Out = []
  if (call && fill(call.reads, step, new Set(), out)) return out
  return [{ kind: 'text', text: step.call }]
}
