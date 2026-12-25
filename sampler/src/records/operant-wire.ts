import type {
  FactoryPoll,
  OperantRecord,
  OperantSub,
} from '@metacensus/library-ui'

/** An Operant as the wire carries it: every scalar present, an absent message
 *  left out. It stands for the contract's type, which the derivations' input
 *  types accept. */
type WireOperant = OperantRecord<WireSub> & {
  name: string
  closedAt: string
  statusReadAt: string
  statusError: string
}
type WireSub = OperantSub & {
  name: string
  concluded: boolean
  failed: string
  closed: boolean
  offered: boolean
  start: number
}

const status = (delegator: string, subs: WireSub[], escalation?: object) => ({
  phase: 'Working',
  waiting: false,
  delegator,
  subs,
  ...(escalation ? { escalation } : {}),
})
const escalation = {
  kind: 'Escalation',
  from: 'root-1/Worker-1',
  text: 'Which scope applies?',
  truncated: false,
}

/** An Operant that delegates and holds its sub `escalated`, and that sub with
 *  its open escalation. */
export const operantList: { items: WireOperant[] } = {
  items: [
    {
      id: 'root-1',
      name: 'Coordinator',
      execution: 'Running',
      startedAt: '2026-12-21T00:57:37Z',
      closedAt: '',
      status: status('', [
        {
          id: 'root-1/Worker-1',
          name: 'Worker',
          concluded: false,
          failed: '',
          closed: false,
          offered: true,
          escalated: true,
          start: 1,
        },
      ]),
      statusReadAt: '2026-12-21T01:02:03Z',
      statusError: '',
      parentId: '',
    },
    {
      id: 'root-1/Worker-1',
      name: 'Worker',
      execution: 'Running',
      startedAt: '2026-12-21T00:58:10Z',
      closedAt: '',
      status: status('root-1', [], escalation),
      statusReadAt: '2026-12-21T01:02:03Z',
      statusError: '',
      parentId: 'root-1',
    },
    {
      id: 'root-2',
      name: 'Coordinator',
      execution: 'Running',
      startedAt: '2026-12-21T00:30:00Z',
      closedAt: '',
      status: status('', [], escalation),
      statusReadAt: '2026-12-21T01:02:03Z',
      statusError: '',
      parentId: '',
    },
  ],
}

export const factoryFetch: FactoryPoll = {
  fetchedAt: '2026-12-24T18:00:00Z',
  failedAt: '',
  error: '',
}
