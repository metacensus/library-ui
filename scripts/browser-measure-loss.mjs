// Reads a measurement of scripts/browser-measure.mjs and answers what a cut loses, in this repository's own source lines.
//
//   node scripts/browser-measure-loss.mjs [--in FILE] --remove REGEX   the lines lost when every test whose "file › title" matches REGEX goes, and `retained`
//   node scripts/browser-measure-loss.mjs [--in FILE] --zero [--top N]   passing tests (not flaky, skipped or failed) that together lose no line, longest first, with their ms
//
// `--in` defaults to test-results/browser-measure.json. `retained` is the lines the kept tests run over the baseline in scripts/browser-measure.baseline.json.
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { URL } from 'node:url'

const args = process.argv.slice(2)
const fail = (message) => {
  process.stderr.write(`${message}\n`)
  process.exit(2)
}
const flag = (name, takes) => {
  const i = args.indexOf(name)
  if (i < 0) return undefined
  const [, value] = args.splice(i, takes ? 2 : 1)
  if (takes && (value === undefined || value.startsWith('--')))
    fail(`${name} takes a value`)
  return takes ? value : true
}
const file = flag('--in', true) ?? 'test-results/browser-measure.json'
const remove = flag('--remove', true)
const zero = flag('--zero', false)
const top = Number(flag('--top', true) ?? 40)
if (!Number.isInteger(top) || top < 0) fail('--top takes a count')
if ((remove === undefined) === (zero === undefined))
  fail('give --remove REGEX or --zero')

const { sources, tests } = JSON.parse(readFileSync(file, 'utf8'))
if (!sources || tests.some((t) => !t.lines))
  fail('the file has no lines: re-run make measure-browser')
const baseline = JSON.parse(
  readFileSync(
    new URL('browser-measure.baseline.json', import.meta.url),
    'utf8',
  ),
).coveredLines
const name = (t) => `${t.file} › ${t.title}`
const each = (t, visit) => {
  for (const [source, flat] of Object.entries(t.lines))
    for (let i = 0; i < flat.length; i += 2)
      for (let n = flat[i]; n <= flat[i + 1]; n++) visit(`${source}:${n}`)
}
// How many tests run each own line.
const owners = new Map()
for (const t of tests)
  each(t, (line) => owners.set(line, (owners.get(line) ?? 0) + 1))
const report = (lost, dropped) => {
  const kept = owners.size - lost
  process.stdout.write(
    `${dropped.length} tests, ${dropped.reduce((s, t) => s + t.ms, 0)} ms: ${lost} lines lost, retained ${(kept / baseline).toFixed(4)} (${kept} of ${baseline})\n`,
  )
}

if (remove !== undefined) {
  const pattern = new RegExp(remove)
  const dropped = tests.filter((t) => pattern.test(name(t)))
  for (const t of dropped)
    each(t, (line) => owners.set(line, owners.get(line) - 1))
  const gone = new Map()
  for (const t of dropped)
    each(t, (line) => {
      if (owners.get(line) === 0) {
        const [source] = line.split(':')
        gone.set(source, (gone.get(source) ?? 0) + 1)
        owners.set(line, -1) // counted once, and still in `owners.size`
      }
    })
  const lost = [...gone.values()].reduce((s, n) => s + n, 0)
  for (const [source, n] of [...gone].sort((a, b) => b[1] - a[1]))
    process.stdout.write(`  ${n}\t${sources[source]}\n`)
  report(lost, dropped)
}

if (zero !== undefined) {
  const dropped = []
  // A skipped, failed or flaky test, or one with no own line, is not a cut.
  const cuts = tests.filter(
    (t) => t.status === 'expected' && Object.keys(t.lines).length > 0,
  )
  for (const t of cuts.sort((a, b) => b.ms - a.ms)) {
    let alone = false
    each(t, (line) => {
      if (owners.get(line) < 2) alone = true
    })
    if (alone) continue
    each(t, (line) => owners.set(line, owners.get(line) - 1))
    dropped.push(t)
  }
  for (const t of dropped.slice(0, top))
    process.stdout.write(`${Math.round(t.ms)}\t${name(t)}\n`)
  report(0, dropped)
}
