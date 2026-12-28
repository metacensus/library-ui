// A step of an analysis plan read as pieces from the stats library's calls.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sentenceOf } from '@metacensus/library-ui'

const plain = (name, extra = {}) => ({
  name,
  defaultValue: '',
  refers: '',
  unsetReads: '',
  choices: [],
  ...extra,
})
const choice = (value, reads) => ({ value, reads })

const calls = [
  {
    call: 'effect_sizes',
    reads: 'Compute effect sizes',
    params: [
      plain('measure', {
        choices: [
          choice('odds_ratio', 'odds ratio'),
          choice('risk_ratio', 'risk ratio'),
        ],
      }),
    ],
  },
  {
    call: 'not_poolable',
    reads:
      "Set aside {row} of {effect_sizes}, because its {effect_sizes.measure} can't be computed without {reason}",
    params: [
      plain('effect_sizes', { refers: 'effect_sizes' }),
      plain('reason', {
        choices: [choice('fewer_than_two_studies', 'a second study')],
      }),
      plain('row', { unsetReads: 'every study' }),
    ],
  },
  {
    call: 'pool',
    reads: 'Pool the studies of {effect_sizes} into one estimate, {method}',
    params: [
      plain('effect_sizes', { refers: 'effect_sizes' }),
      plain('method', {
        defaultValue: 'random_effects',
        choices: [
          choice('fixed_effect', 'treating them as sharing one true effect'),
          choice(
            'random_effects',
            'letting each study have its own true effect, the spread between studies estimated by {tau_squared}',
          ),
        ],
      }),
      plain('tau_squared', {
        defaultValue: 'reml',
        choices: [
          choice('reml', 'restricted maximum likelihood'),
          choice('dersimonian_laird', 'the DerSimonian-Laird method'),
        ],
      }),
    ],
  },
  {
    call: 'forest_plot',
    reads:
      "Draw each study's {pool.effect_sizes.measure} and the pooled estimate of {pool}, and save the plot as {file}",
    params: [
      plain('pool', { refers: 'pool' }),
      plain('file', { pattern: '[a-z]+\\.svg' }),
    ],
  },
]

const step = (id, call, ...params) => ({
  step: id,
  call,
  params: params.map(([name, value]) => ({ name, value })),
})
const plan = [
  step('s1', 'effect_sizes', ['measure', 'odds_ratio']),
  step('s2', 'pool', ['effect_sizes', 's1'], ['method', 'fixed_effect']),
  step('s3', 'pool', ['effect_sizes', 's1']),
  step(
    's4',
    'not_poolable',
    ['effect_sizes', 's1'],
    ['reason', 'fewer_than_two_studies'],
  ),
  step('s5', 'forest_plot', ['pool', 's3'], ['file', 'forest.svg']),
]
const read = (p, id, c = calls) =>
  sentenceOf(
    p,
    p.find((s) => s.step === id),
    c,
  )
const words = (pieces) =>
  pieces
    .map((p) => (p.kind === 'step' ? `[step ${p.position}]` : p.text))
    .join('')

test('a pool with its method set reads that choice', () => {
  assert.equal(
    words(read(plan, 's2')),
    'Pool the studies of [step 1] into one estimate, treating them as sharing one true effect',
  )
})

test('an unset method reads its default, braces filled, each value carrying its param', () => {
  const pieces = read(plan, 's3')
  assert.equal(
    words(pieces),
    'Pool the studies of [step 1] into one estimate, letting each study have its own true effect, the spread between studies estimated by restricted maximum likelihood',
  )
  assert.deepEqual(pieces[1], { kind: 'step', step: 's1', position: 1 })
  assert.deepEqual(pieces.slice(-2), [
    {
      kind: 'value',
      step: 's3',
      param: 'method',
      text: 'letting each study have its own true effect, the spread between studies estimated by ',
    },
    {
      kind: 'value',
      step: 's3',
      param: 'tau_squared',
      text: 'restricted maximum likelihood',
    },
  ])
})

test('an unset optional param with no default reads its unset words, and a measure reads through a reference', () => {
  const pieces = read(plan, 's4')
  assert.equal(
    words(pieces),
    "Set aside every study of [step 1], because its odds ratio can't be computed without a second study",
  )
  assert.deepEqual(pieces[1], {
    kind: 'value',
    step: 's4',
    param: 'row',
    text: 'every study',
  })
  assert.deepEqual(pieces[5], {
    kind: 'value',
    step: 's1',
    param: 'measure',
    text: 'odds ratio',
  })
})

test('a path along refers reads the measure of the step behind the step', () => {
  assert.equal(
    words(read(plan, 's5')),
    "Draw each study's odds ratio and the pooled estimate of [step 3], and save the plot as forest.svg",
  )
})

test('a step whose braces cannot fill reads as its call', () => {
  const asCall = (id) => [
    { kind: 'text', text: plan.find((s) => s.step === id).call },
  ]
  // a value outside choices
  const odd = [
    ...plan.slice(0, 1),
    step('s2', 'pool', ['effect_sizes', 's1'], ['method', 'bayes']),
  ]
  assert.deepEqual(read(odd, 's2'), [{ kind: 'text', text: 'pool' }])
  // a reference to no step, to a later one, to itself, and to one of another call
  for (const target of ['s9', 's3', 's2', 's1']) {
    const p = [
      step('s1', 'pool', ['effect_sizes', 's2']),
      step('s2', 'pool', ['effect_sizes', target]),
      step('s3', 'effect_sizes', ['measure', 'odds_ratio']),
    ]
    assert.deepEqual(read(p, 's2'), [{ kind: 'text', text: 'pool' }])
  }
  // a reference to a step of the wrong call, though it comes before
  const wrong = [
    step('s1', 'effect_sizes', ['measure', 'odds_ratio']),
    step('s2', 'pool', ['effect_sizes', 's1']),
    step('s3', 'pool', ['effect_sizes', 's2']),
  ]
  assert.deepEqual(read(wrong, 's3'), [{ kind: 'text', text: 'pool' }])
  // a nested reference that points past its holder but before the reader
  const nested = [
    step('s1', 'pool', ['effect_sizes', 's2']),
    step('s2', 'effect_sizes', ['measure', 'odds_ratio']),
    step('s3', 'forest_plot', ['pool', 's1'], ['file', 'a.svg']),
  ]
  assert.deepEqual(read(nested, 's3'), [{ kind: 'text', text: 'forest_plot' }])
  // a required param left unset
  const unset = [plan[0], step('s2', 'forest_plot', ['file', 'a.svg'])]
  assert.deepEqual(read(unset, 's2'), [{ kind: 'text', text: 'forest_plot' }])
  // a call the registry lacks
  assert.deepEqual(read(plan, 's1', []), asCall('s1'))
  // a value that is not a string
  const num = [
    plan[0],
    step('s2', 'pool', ['effect_sizes', { kind: 'Number' }]),
  ]
  assert.deepEqual(read(num, 's2'), [{ kind: 'text', text: 'pool' }])
})

test('braces that lead back to their own param read as the call, and never loop', () => {
  const loop = [
    {
      call: 'pool',
      reads: 'Pool, {method}',
      params: [
        plain('method', {
          choices: [choice('a', 'one of {other}'), choice('b', 'b')],
        }),
        plain('other', {
          choices: [choice('x', 'then {method}')],
        }),
      ],
    },
  ]
  const p = [step('s1', 'pool', ['method', 'a'], ['other', 'x'])]
  assert.deepEqual(read(p, 's1', loop), [{ kind: 'text', text: 'pool' }])
  const self = [
    {
      call: 'pool',
      reads: '{method}',
      params: [plain('method', { choices: [choice('a', 'a {method}')] })],
    },
  ]
  assert.deepEqual(read([step('s1', 'pool', ['method', 'a'])], 's1', self), [
    { kind: 'text', text: 'pool' },
  ])
})
