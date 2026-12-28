import { stepParamsChanged, type StepParamsStep } from './stepParams.js'

/** A revision of an analysis spec as the walks read it; the contract's
 *  AnalysisSpec assigns to it. `plan` is the revision's whole plan, `changes`
 *  the parts it changed, and `fromProposal` the `seq` of the agent message
 *  whose proposal it applied, 0 or absent for a member's own edit. */
export type ProvenanceRevision = {
  revision: number
  changes: readonly { part: string; key: string }[]
  fromProposal?: number
  plan: readonly (StepParamsStep & { step: string })[]
}

/** An agent's reason for one part, key and parameter, as the contract's
 *  AnalysisChatMessage.Proposal.Reason holds it. */
export type ProvenanceReason = {
  part: string
  key: string
  param: string
  why: string
}

/** A chat message as reasonOf reads it; the contract's AnalysisChatMessage
 *  assigns to it. */
export type ProvenanceMessage = {
  seq: number
  proposal?: { reasons?: readonly ProvenanceReason[] }
}

const oldestFirst = (revisions: readonly ProvenanceRevision[]) =>
  [...revisions].sort((a, b) => a.revision - b.revision)

/** The latest revision whose `changes` name `(part, key)`, or `undefined`
 *  when none does. A member's later edit of the part is that revision. */
export function partChangedIn(
  revisions: readonly ProvenanceRevision[],
  part: string,
  key = '',
): ProvenanceRevision | undefined {
  return oldestFirst(revisions)
    .reverse()
    .find((r) => r.changes.some((c) => c.part === part && c.key === key))
}

/** The latest revision that changed one parameter of one step, each
 *  revision's step compared with the one before through `stepParamsChanged`;
 *  the first revision holding the step changed every parameter it sets, and
 *  a revision that removes the parameter counts as its change.
 *  `undefined` when the step never held the parameter. A later edit of
 *  another parameter of the step leaves this one's revision as it was. */
export function stepParamChangedIn(
  revisions: readonly ProvenanceRevision[],
  step: string,
  param: string,
): ProvenanceRevision | undefined {
  let found: ProvenanceRevision | undefined
  let before: StepParamsStep | undefined
  for (const r of oldestFirst(revisions)) {
    const after = r.plan.find((s) => s.step === step)
    if (stepParamsChanged(before, after).includes(param)) found = r
    before = after
  }
  return found
}

/** Why the agent set a part, a key of it or, with `param`, one parameter of
 *  the step `key` names: the reason in the proposal message that the latest
 *  revision to change it applied, as `fromProposal` names it. `undefined`
 *  when a member's own revision last changed it, the proposal gave no reason
 *  or its message is not among `messages`. A `param` of `''` reads the part
 *  as a whole. */
export function reasonOf(
  revisions: readonly ProvenanceRevision[],
  messages: readonly ProvenanceMessage[],
  part: string,
  key = '',
  param = '',
): string | undefined {
  const revision = param
    ? stepParamChangedIn(revisions, key, param)
    : partChangedIn(revisions, part, key)
  if (!revision?.fromProposal) return undefined
  return messages
    .find((m) => m.seq === revision.fromProposal)
    ?.proposal?.reasons?.find(
      (r) => r.part === part && r.key === key && r.param === param,
    )?.why
}
