import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { TASK_ORDER } from '../sampler/src/ux-deep/epic.ts'
import { CHAPTERS, FINDINGS } from '../sampler/src/ux-overhaul/findings.ts'

const sheet = join(import.meta.dirname, '../sampler/src/ux-deep')
const dir = join(sheet, 'changes')
const pages = join(import.meta.dirname, '../sampler/src/pages')

/** What is wrong with the Tasks' changes, a line each: a field a change must
 *  carry and lacks, a rule with no chapter or anchor, a reach outside 1–5, or
 *  an id two changes share. */
function problems(tasks) {
  const found = []
  const seen = new Map()
  for (const { issue, name, changes } of tasks) {
    if (!Number.isInteger(issue) || !name || !Array.isArray(changes))
      found.push(`#${issue}: a Task wants an issue, a name and its changes`)
    for (const change of changes ?? []) {
      const at = `#${issue} ${change.id ?? '(no id)'}`
      for (const field of ['id', 'title', 'before', 'after', 'keep'])
        if (typeof change[field] !== 'string' || !change[field].trim())
          found.push(`${at}: ${field}`)
      if (!Array.isArray(change.rules) || !change.rules.length)
        found.push(`${at}: rules`)
      for (const rule of change.rules ?? [])
        if (!(rule.chapter in CHAPTERS) || !rule.anchor || !rule.says)
          found.push(`${at}: rule ${rule.chapter}#${rule.anchor}`)
      if (![1, 2, 3, 4, 5].includes(change.reach)) found.push(`${at}: reach`)
      if (!Array.isArray(change.breaks)) found.push(`${at}: breaks`)
      if (
        !Array.isArray(change.where) ||
        !change.where.length ||
        change.where.some((path) => !path.startsWith('/'))
      )
        found.push(`${at}: where`)
      if (change.id && seen.has(change.id))
        found.push(`${at}: id shared with #${seen.get(change.id)}`)
      seen.set(change.id, issue)
    }
  }
  return found
}

const good = {
  id: 'a',
  title: 'A',
  rules: [{ chapter: 'screen', anchor: 'cognitive-load', says: 'keep it' }],
  where: ['/'],
  before: 'b',
  after: 'c',
  breaks: [],
  keep: 'Keep.',
  reach: 1,
}

test('problems finds a change missing rules, before, after, keep or reach, and an id two changes share', () => {
  assert.deepEqual(problems([{ issue: 1, name: 'T', changes: [good] }]), [])
  for (const field of ['rules', 'before', 'after', 'keep', 'reach']) {
    const rest = { ...good }
    delete rest[field]
    assert.deepEqual(
      problems([{ issue: 1, name: 'T', changes: [rest] }]),
      [`#1 a: ${field}`],
      field,
    )
  }
  assert.deepEqual(
    problems([
      { issue: 1, name: 'T', changes: [good] },
      { issue: 2, name: 'U', changes: [good] },
    ]),
    ['#2 a: id shared with #1'],
  )
})

/** Every Task's file, as it exports it. */
async function tasks() {
  const found = []
  for (const file of readdirSync(dir).filter((file) => file.endsWith('.ts'))) {
    const { task } = await import(join(dir, file))
    assert.ok(task, `${file} exports task`)
    found.push(task)
  }
  return found
}

const changes = async () => (await tasks()).flatMap((task) => task.changes)

test('every Task’s change file carries whole changes, under ids no two share', async () => {
  assert.deepEqual(problems(await tasks()), [])
})

test('every Task of the Epic has a change file, and every file is a Task of the Epic', async () => {
  assert.deepEqual(
    (await tasks()).map(({ issue }) => issue).sort(),
    [...TASK_ORDER].sort(),
  )
})

/** The source of the sampler page at `path`, or undefined where none is. */
function page(path) {
  const route = path.replace(/[?#].*$/, '').replace(/^\/|\/$/g, '')
  return [`${route || 'index'}.astro`, join(route, 'index.astro')]
    .map((file) => join(pages, file))
    .filter(existsSync)
    .map((file) => readFileSync(file, 'utf8'))[0]
}

/** Whether the page holds an example `id`: written as is, or computed, as
 *  the home's families and the tokens' grounds are, which the browser spec
 *  that walks the sheet reaches. */
const holds = (source, id) =>
  source.includes(`id="${id}"`) || /\bid=\{/.test(source)

test('every change’s `where` is a sampler page, its hash an example there', async () => {
  const broken = []
  for (const { id, where } of await changes())
    for (const path of where) {
      const source = page(path)
      const hash = /#(.+)$/.exec(path)?.[1]
      if (
        !source ||
        (hash && !path.startsWith('/app/') && !holds(source, hash))
      )
        broken.push(`${id}: ${path}`)
    }
  assert.deepEqual(broken, [])
})

test('every first-pass finding a change goes past is on the first sheet', async () => {
  const ids = new Set(FINDINGS.map(({ id }) => id))
  assert.deepEqual(
    (await changes()).flatMap(({ id, firstPass = [] }) =>
      firstPass
        .filter((finding) => !ids.has(finding))
        .map((f) => `${id}: ${f}`),
    ),
    [],
  )
})

test('every screenshot is a committed WebP of at most 150 KB', async () => {
  const broken = []
  for (const { id, shots } of await changes())
    for (const name of Object.values(shots ?? {})) {
      const file = join(sheet, 'shots', name)
      if (!name.endsWith('.webp') || !existsSync(file))
        broken.push(`${id}: ${name}`)
      else if (statSync(file).size > 150 * 1024)
        broken.push(`${id}: ${name} is ${statSync(file).size} bytes`)
    }
  assert.deepEqual(broken, [])
})
