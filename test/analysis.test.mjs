// An analysis finding's cautions and a spec revision's changes, run against the built package.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findingCautions, specChanges } from '@metacensus/library-ui'

const pooled = (n) => ({
  kind: 'PooledEstimate',
  pooledEstimate: {
    step: 's1',
    rows: Array.from({ length: n }, (_, i) => ({ paperId: `p${i}` })),
  },
})
const heterogeneity = {
  kind: 'Heterogeneity',
  heterogeneity: { step: 's2', iSquared: 's2/i2' },
}
const narrative = {
  kind: 'Narrative',
  narrative: { text: 'Pooled {s1/estimate}.' },
}

test('findingCautions puts each caution on the findings its rule names', () => {
  const cases = [
    ['no findings', [], []],
    ['a pool of four studies', [pooled(4)], [['FewerThanFiveStudies']]],
    ['a pool of five studies, the threshold', [pooled(5)], [[]]],
    ['an empty pool', [pooled(0)], [['FewerThanFiveStudies']]],
    [
      'a heterogeneity beside a pool of four',
      [pooled(4), heterogeneity, narrative],
      [['FewerThanFiveStudies'], ['HeterogeneityUnreliable'], []],
    ],
    [
      'a heterogeneity before a pool of four',
      [heterogeneity, pooled(4)],
      [['HeterogeneityUnreliable'], ['FewerThanFiveStudies']],
    ],
    [
      'a heterogeneity beside a pool of five',
      [pooled(5), heterogeneity],
      [[], []],
    ],
    [
      'a heterogeneity beside pools of five and four',
      [pooled(5), pooled(4), heterogeneity],
      [[], ['FewerThanFiveStudies'], ['HeterogeneityUnreliable']],
    ],
    ['a heterogeneity with no pool', [heterogeneity], [[]]],
  ]
  for (const [name, findings, want] of cases)
    assert.deepEqual(findingCautions(findings), want, name)
})

const filter = (field, values = ['v1']) => ({
  field,
  operator: 'In',
  values,
  acts: [],
})

const spec = {
  id: 'spec-1',
  topicId: 't1',
  revision: 1,
  userId: 'u1',
  question: 'Does DPYD*2A raise toxicity?',
  selection: {
    runId: 'r1',
    schemaVersion: 'v1',
    outcome: filter('outcome'),
    exposure: filter('genotype'),
    comparator: filter('genotype_ref'),
    measure: 'OddsRatio',
    includeDerived: false,
    filters: [filter('ancestry'), filter('dose')],
    tally: '',
  },
  comparability: {
    variants: [{ name: 'DPYD*2A', raw: ['IVS14+1G>A'], why: '', acts: [] }],
    studies: [
      {
        paperId: 'p1',
        rowId: 'r1',
        why: '',
        acts: [],
        exposedRowId: '',
        comparatorRowId: '',
      },
    ],
    overlaps: [{ keptPaperId: 'p1', droppedPaperId: 'p2', why: '', acts: [] }],
    exclusions: [{ paperId: 'p3', why: 'case report', acts: [] }],
  },
  plan: [
    {
      step: 's1',
      call: 'pool',
      params: [{ name: 'model', value: 'random_effects' }],
      why: '',
    },
    { step: 's2', call: 'heterogeneity', params: [], why: '' },
  ],
  sandbox: 'Python',
  fromProposal: 0,
}

// `spec` with `edit` applied to a deep copy, as the next revision.
const revised = (edit) => {
  const next = JSON.parse(JSON.stringify(spec))
  next.revision = 2
  edit(next)
  return next
}

const change = (part, kind = 'Changed', key = '') => ({ part, key, kind })

test('specChanges names each part and key a revision changed', () => {
  const cases = [
    ['revision 1', undefined, spec, []],
    ['the same content', spec, revised(() => {}), []],
    [
      'server-set fields alone',
      spec,
      revised((s) =>
        Object.assign(s, { userId: 'u2', recorded: 'now', confirmation: {} }),
      ),
      [],
    ],
    [
      'the question',
      spec,
      revised((s) => (s.question = 'Does it?')),
      [change('Question')],
    ],
    [
      'the run',
      spec,
      revised((s) => (s.selection.runId = 'r2')),
      [change('Run')],
    ],
    [
      'the schema version',
      spec,
      revised((s) => (s.selection.schemaVersion = 'v2')),
      [change('Run')],
    ],
    [
      'the outcome',
      spec,
      revised((s) => (s.selection.outcome.values = ['v2'])),
      [change('Outcome')],
    ],
    [
      'the outcome set',
      revised((s) => delete s.selection.outcome),
      spec,
      [change('Outcome')],
    ],
    [
      'the exposure',
      spec,
      revised((s) => (s.selection.exposure.operator = 'NotIn')),
      [change('Exposure')],
    ],
    [
      'the comparator',
      spec,
      revised((s) => delete s.selection.comparator),
      [change('Comparator')],
    ],
    [
      'the measure',
      spec,
      revised((s) => (s.selection.measure = 'RiskRatio')),
      [change('Measure')],
    ],
    [
      'derived values',
      spec,
      revised((s) => (s.selection.includeDerived = true)),
      [change('Derived')],
    ],
    [
      'a filter added',
      spec,
      revised((s) => s.selection.filters.push(filter('sex'))),
      [change('Filter', 'Added', 'sex')],
    ],
    [
      'a filter removed',
      spec,
      revised((s) => s.selection.filters.shift()),
      [change('Filter', 'Removed', 'ancestry')],
    ],
    [
      'a filter changed',
      spec,
      revised((s) => (s.selection.filters[1].values = ['v2'])),
      [change('Filter', 'Changed', 'dose')],
    ],
    [
      'filters reordered',
      spec,
      revised((s) => s.selection.filters.reverse()),
      [],
    ],
    [
      'a variant',
      spec,
      revised((s) => s.comparability.variants[0].raw.push('c.1905+1G>A')),
      [change('Variant', 'Changed', 'DPYD*2A')],
    ],
    [
      'a study',
      spec,
      revised((s) => (s.comparability.studies = [])),
      [change('Study', 'Removed', 'p1')],
    ],
    [
      'an overlap',
      spec,
      revised((s) =>
        s.comparability.overlaps.push({
          keptPaperId: 'p1',
          droppedPaperId: 'p4',
          why: '',
          acts: [],
        }),
      ),
      [change('Overlap', 'Added', 'p4')],
    ],
    [
      'an exclusion',
      spec,
      revised((s) => (s.comparability.exclusions[0].why = 'review')),
      [change('Exclusion', 'Changed', 'p3')],
    ],
    [
      'a step',
      spec,
      revised((s) => (s.plan[0].params[0].value = 'fixed_effect')),
      [change('Step', 'Changed', 's1')],
    ],
    [
      'the sandbox',
      spec,
      revised((s) => (s.sandbox = 'R')),
      [change('Sandbox')],
    ],
    [
      'counts set',
      spec,
      revised(
        (s) => (s.selection.counts = { events: 'n_events', total: 'n_total' }),
      ),
      [change('Counts')],
    ],
    [
      'the tally',
      spec,
      revised((s) => (s.selection.tally = 'n_total')),
      [change('Tally')],
    ],
    [
      'several parts, in the order Part lists them',
      spec,
      revised((s) => {
        s.sandbox = 'R'
        s.plan.push({ step: 's3', call: 'forest', params: [], why: '' })
        s.plan.shift()
        s.selection.filters.push(filter('sex'))
        s.question = 'Does it?'
      }),
      [
        change('Question'),
        change('Filter', 'Added', 'sex'),
        change('Step', 'Added', 's3'),
        change('Step', 'Removed', 's1'),
        change('Sandbox'),
      ],
    ],
    [
      'a key held twice, its last entry before and its first after',
      revised((s) => s.selection.filters.push(filter('dose', ['v9']))),
      revised((s) => s.selection.filters.push(filter('dose', ['v9']))),
      [change('Filter', 'Changed', 'dose')],
    ],
    [
      'a draft that leaves its zero values out',
      { question: '', plan: [] },
      {
        selection: { filters: [], includeDerived: false },
        sandbox: 'Unspecified',
      },
      [],
    ],
    [
      'a draft that leaves its nested enums out',
      revised((s) => {
        s.selection.outcome.operator = 'Unspecified'
        s.selection.exposure.acts = [{ act: 'Unspecified', method: '' }]
      }),
      revised((s) => {
        delete s.selection.outcome.operator
        s.selection.exposure.acts = [{ method: '' }]
      }),
      [],
    ],
    [
      'a nested enum left out against one set',
      spec,
      revised((s) => delete s.selection.outcome.operator),
      [change('Outcome')],
    ],
    [
      'a question spelled Unspecified',
      revised((s) => (s.question = '')),
      revised((s) => (s.question = 'Unspecified')),
      [change('Question')],
    ],
  ]
  for (const [name, was, now, want] of cases)
    assert.deepEqual(specChanges(was, now), want, name)
})
