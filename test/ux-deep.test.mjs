import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { CHAPTERS } from '../sampler/src/ux-overhaul/findings.ts'

const dir = join(import.meta.dirname, '../sampler/src/ux-deep/changes')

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
  rules: [{ chapter: 'laws', anchor: 'cognitive-load', says: 'keep it' }],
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

test('every Task’s change file carries whole changes, under ids no two share', async () => {
  const files = readdirSync(dir).filter((file) => file.endsWith('.ts'))
  assert.ok(files.includes('sheet.ts'))
  const tasks = []
  for (const file of files) {
    const { task } = await import(join(dir, file))
    assert.ok(task, `${file} exports task`)
    tasks.push(task)
  }
  assert.deepEqual(problems(tasks), [])
})
