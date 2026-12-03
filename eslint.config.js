import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import { FAMILIES } from './packages/library-ui/src/families.ts'

const layers =
  'A static component works with no JavaScript, so it imports no app component: see the README on layers.'
const families =
  'An element imports only from its own family or one before it in FAMILIES: see the README on families.'

const statics = [
  { regex: '(^|/)app(/|$)', message: layers },
  { regex: '(^|/)index(\\.js)?$', message: layers },
  { regex: '^@metacensus/library-ui(/pdf)?$', message: layers },
]

/** The rules failing an import, static or dynamic, whose source matches a pattern. */
const restrict = (patterns) => ({
  'no-restricted-imports': ['error', { patterns }],
  'no-restricted-syntax': [
    'error',
    ...patterns.map(({ regex, message }) => ({
      selector: `ImportExpression[source.value=/${regex.replaceAll('/', '\\/')}/]`,
      message,
    })),
  ],
})

export default tseslint.config(
  {
    ignores: [
      'packages/library-ui/dist',
      'node_modules',
      'browser/site/dist',
      'browser/site/.astro',
      'sampler/public',
      'sampler/.astro',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...FAMILIES.flatMap(({ id }, i) => {
    const dir = `packages/library-ui/src/${id}`
    const higher = FAMILIES.slice(i + 1).map((family) => family.id)
    const up = higher.length
      ? [{ regex: `(^|/)(${higher.join('|')})(/|$)`, message: families }]
      : []
    return [
      {
        files: [`${dir}/**`],
        ignores: [`${dir}/app/**`],
        rules: restrict([...statics, ...up]),
      },
      ...(up.length ? [{ files: [`${dir}/app/**`], rules: restrict(up) }] : []),
    ]
  }),
)
