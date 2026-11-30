import js from '@eslint/js'
import tseslint from 'typescript-eslint'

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
  { files: ['**/*.cjs'], languageOptions: { globals: { module: 'readonly' } } },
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
            {
              regex: '(^|/)app(/|$)',
              message:
                'A static component works with no JavaScript, so it imports no app component: see the README on layers.',
            },
          ],
        },
      ],
    },
  },
)
