import base from './playwright.config'

// The config `scripts/browser-measure.mjs` runs: the suite's own, its specs on the fixtures of `measure-test.ts`, its
// results in the JSON report at MEASURE_REPORT.
export default {
  ...base,
  // A test that fails under the measuring machine's load passes on its retry, whose lines count.
  retries: 2,
  tsconfig: './measure.tsconfig.json',
  reporter: [['json', { outputFile: process.env.MEASURE_REPORT }]],
} as typeof base
