/** A sub-Operant as its delegator holds it; the contract's Operant.Sub
 *  assigns to it. */
export type OperantSub = { id: string; escalated: boolean }

/** An Operant as the derivations read it; the contract's Operant assigns to
 *  it. `status` is absent until a GetStatus query has answered. */
export type OperantRecord<S extends OperantSub = OperantSub> = {
  id: string
  execution:
    | 'Unspecified'
    | 'Running'
    | 'Completed'
    | 'Failed'
    | 'Canceled'
    | 'Terminated'
    | 'TimedOut'
  /** RFC 3339: when the latest run started. */
  startedAt: string
  /** The workflow that started it as a child; empty at a root. */
  parentId: string
  status?: {
    /** The delegator's workflow id; empty at a root. */
    delegator: string
    subs: readonly S[]
    /** The Operant's own open escalation; absent when none is open. */
    escalation?: object
  }
}

/** The operants by id, as the derivations look one up. */
export type OperantIndex<O extends OperantRecord = OperantRecord> = ReadonlyMap<
  string,
  O
>

/** What an Operant's delegator is, as the listing holds it. A plain workflow
 *  that delegates answers no GetStatus, so it is listed with no `status`, as
 *  is an Operant whose first answer has not arrived. */
export type DelegatorKind<O extends OperantRecord = OperantRecord> =
  | { kind: 'root' }
  | { kind: 'unread' }
  | { kind: 'unlisted'; id: string }
  | { kind: 'ended'; operant: O }
  | { kind: 'workflow'; operant: O }
  | { kind: 'operant'; operant: O }

/** As `OperantList.items`, by id. */
export function operantIndex<O extends OperantRecord>(
  operants: readonly O[],
): OperantIndex<O> {
  return new Map(operants.map((o) => [o.id, o]))
}

/** What the Operant's delegator is. Only `status.delegator` names it. */
export function delegatorOf<O extends OperantRecord>(
  op: OperantRecord,
  index: OperantIndex<O>,
): DelegatorKind<O> {
  if (!op.status) return { kind: 'unread' }
  const id = op.status.delegator
  if (id === '') return { kind: 'root' }
  const operant = index.get(id)
  if (!operant) return { kind: 'unlisted', id }
  if (operant.execution !== 'Running') return { kind: 'ended', operant }
  return { kind: operant.status ? 'operant' : 'workflow', operant }
}

/** What its delegator holds of the Operant, when the delegator is a listed,
 *  running Operant that has answered and names it. */
export function subOf<S extends OperantSub, O extends OperantRecord<S>>(
  op: OperantRecord,
  index: OperantIndex<O>,
): S | undefined {
  const delegator = delegatorOf(op, index)
  if (delegator.kind !== 'operant') return undefined
  return delegator.operant.status?.subs.find((s) => s.id === op.id)
}

/** Whether the Operant holds an escalation that is a person's to answer. Every
 *  escalation is sent to its delegator; it waits for a person unless the
 *  delegator is a running Operant that has marked this one `escalated`, which
 *  makes it the delegator Agent's to answer. A run that has ended waits for
 *  no one. Between the escalation's send and its delegator's receipt, the
 *  escalation reads as a person's; the next poll corrects it. */
export function waitsForPerson(
  op: OperantRecord,
  index: OperantIndex,
): boolean {
  if (!op.status?.escalation || op.execution !== 'Running') return false
  return subOf(op, index)?.escalated !== true
}

/** The one place the order of escalations is chosen: the run's start, oldest
 *  first. */
export function escalationSortKey(op: OperantRecord): string {
  return op.startedAt
}

/** The running Operants with an open escalation, by whom each waits on. */
export function escalations<O extends OperantRecord>(
  operants: readonly O[],
): { forPerson: O[]; heldByAgent: O[] } {
  const index = operantIndex(operants)
  const open = operants
    .filter((o) => o.execution === 'Running' && o.status?.escalation)
    .sort((a, b) => {
      const [x, y] = [escalationSortKey(a), escalationSortKey(b)]
      return x < y ? -1 : x > y ? 1 : 0
    })
  return {
    forPerson: open.filter((o) => waitsForPerson(o, index)),
    heldByAgent: open.filter((o) => !waitsForPerson(o, index)),
  }
}

/** The chain from the root to `id` through `parentId`. It begins at the
 *  highest ancestor the listing holds, and stops short of a cycle; it is empty
 *  for an unlisted id. */
export function pathTo<O extends OperantRecord>(
  index: OperantIndex<O>,
  id: string,
): O[] {
  const chain: O[] = []
  const seen = new Set<string>()
  for (let at = index.get(id); at && !seen.has(at.id);) {
    seen.add(at.id)
    chain.push(at)
    at = at.parentId === '' ? undefined : index.get(at.parentId)
  }
  return chain.reverse()
}

/** The factory poll as `FactoryFetch` records it. */
export type FactoryPoll = {
  fetchedAt: string
  failedAt: string
  error: string
}

/** Whether the listing can be trusted as current: `none` before any poll or
 *  with no factory, `stale` while the latest poll has failed and the listing
 *  is the last good one, else `fresh`. */
export function pollState(
  fetch: FactoryPoll | undefined,
): 'none' | 'fresh' | 'stale' {
  if (!fetch) return 'none'
  if (fetch.failedAt !== '') return 'stale'
  return fetch.fetchedAt === '' ? 'none' : 'fresh'
}
