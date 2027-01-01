import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import { FAMILIES } from './packages/library-ui/src/families.ts'

const layers =
  'A static component works with no JavaScript, so it imports no app component: see the README on layers.'
const families =
  'An element imports only from its own family or one before it in FAMILIES: see the README on families.'

const self = 'Import a family by relative path, not through an entry.'
const node =
  'Only the Node entries under ./pdf import a Node builtin or fontkit.'

const title = {
  selector:
    'JSXOpeningElement[name.name=/^(?!iframe$)[a-z]/] > JSXAttribute[name.name="title"]',
  message:
    'An element carries no title attribute: use a Tooltip, an EntityRef preview or a Popover. See the README on title.',
}

const swallowed = [
  {
    selector: 'CatchClause[param=null]',
    message:
      'Bind the error and handle or rethrow it; a kept fallback says why in its disable comment',
  },
  {
    selector:
      'CallExpression[callee.property.name="catch"] > :function[params.length=0]',
    message:
      'Bind the error and handle or rethrow it; a kept fallback says why in its disable comment',
  },
]

const locales = ['DateTimeFormat', 'NumberFormat', 'RelativeTimeFormat']
  .map((name) => ({
    selector: `NewExpression[callee.object.name="Intl"][callee.property.name="${name}"] > Literal:first-child, CallExpression[callee.object.name="Intl"][callee.property.name="${name}"] > Literal:first-child`,
    message: 'Read LOCALE from ground/locale.ts, the one locale.',
  }))
  .concat({
    selector:
      'CallExpression[callee.property.name=/^toLocale.*String$/] > Literal:first-child',
    message: 'Read LOCALE from ground/locale.ts, the one locale.',
  })

const statics = [{ regex: '(^|/)app(/|$)', message: layers }]
const nodeOnly = [{ regex: '^(node:|@pdf-lib/fontkit$)', message: node }]
const pdf = 'packages/library-ui/src/evidence/pdf'
const nodeFiles = [
  'layer.ts',
  'locate.ts',
  'node.ts',
  'ocr.ts',
  'ocr-worker.cts',
].map((file) => `${pdf}/${file}`)
const engine = {
  regex: '^(tesseract\\.js|@tesseract\\.js-data/)',
  message: 'Only ./pdf/ocr and its worker load the OCR engine.',
  file: `${pdf}/ocr.ts`,
}
const writer = {
  regex: '^pdf-lib$',
  message: "Only ./pdf/ocr's text layer loads pdf-lib.",
  file: `${pdf}/layer.ts`,
}
const peers = [engine, writer]
const inBrowser = {
  '@typescript-eslint/no-restricted-imports': [
    'error',
    {
      patterns: [
        {
          regex: '^@metacensus/library-ui/pdf/(locate|ocr)$',
          allowTypeImports: true,
          message: 'locate and ocr run only in Node: import their types only.',
        },
      ],
    },
  ],
}
const entries = [
  { regex: '^(\\.\\./)+index(\\.js)?$', message: self },
  { regex: '^@metacensus/library-ui(/|$)', message: self },
]

const restrict = (patterns, syntax = []) => ({
  'no-restricted-imports': [
    'error',
    { patterns: patterns.map(({ regex, message }) => ({ regex, message })) },
  ],
  'no-restricted-syntax': [
    'error',
    title,
    ...swallowed,
    ...syntax,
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
      'browser/site/policy/.astro',
      'sampler/dist',
      'sampler/public',
      'sampler/.astro',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { rules: { 'no-restricted-syntax': ['error', title, ...swallowed] } },
  {
    files: ['browser/**/*.ts'],
    languageOptions: { parserOptions: { projectService: true } },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  },
  {
    files: ['packages/**', 'sampler/src/**'],
    rules: restrict(peers),
  },
  // The browser specs build their fixtures with pdf-lib, in Node.
  { files: ['browser/**'], rules: restrict([engine]) },
  {
    files: ['sampler/src/**', 'browser/**'],
    rules: inBrowser,
  },
  {
    files: ['packages/library-ui/src/*.ts'],
    rules: restrict([...nodeOnly, ...peers], locales),
  },
  ...FAMILIES.flatMap(({ id }, i) => {
    const dir = `packages/library-ui/src/${id}`
    const higher = FAMILIES.slice(i + 1).map((family) => family.id)
    const up = higher.length
      ? [{ regex: `(^|/)(${higher.join('|')})(/|$)`, message: families }]
      : []
    const own = nodeFiles.filter((file) => file.startsWith(`${dir}/`))
    // Each block follows the one it narrows, so its rules replace those.
    return [
      {
        files: [`${dir}/**`],
        rules: restrict(
          [...statics, ...entries, ...up, ...nodeOnly, ...peers],
          locales,
        ),
      },
      {
        files: [`${dir}/app/**`],
        rules: restrict([...entries, ...up, ...nodeOnly, ...peers], locales),
      },
      ...own.map((file) => ({
        files: [file],
        rules: restrict(
          [
            ...statics,
            ...entries,
            ...up,
            ...peers.filter((peer) => peer.file !== file),
          ],
          locales,
        ),
      })),
    ]
  }),
)
