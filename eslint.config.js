import js from '@eslint/js'
import tseslint from 'typescript-eslint'

const layers =
  'A static component works with no JavaScript, so it imports no app component: see the README on layers.'

export default tseslint.config(
  {
    ignores: [
      'packages/library-ui/dist',
      'node_modules',
      'browser/site/dist',
      'browser/site/.astro',
      'sampler/dist',
      'sampler/public',
      'sampler/.astro',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['packages/library-ui/src/**'],
    ignores: [
      'packages/library-ui/src/app/**',
      'packages/library-ui/src/index.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '(^|/)app(/|$)', message: layers },
            { regex: '(^|/)index(\\.js)?$', message: layers },
            { regex: '^@metacensus/library-ui(/pdf)?$', message: layers },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'ImportExpression[source.value=/(^|\\/)(app(\\/|$)|index(\\.js)?$)|^@metacensus\\/library-ui(\\/pdf)?$/]',
          message: layers,
        },
      ],
    },
  },
)
