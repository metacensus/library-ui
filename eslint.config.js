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
)
