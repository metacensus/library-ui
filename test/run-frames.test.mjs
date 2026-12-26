// The frame derivations pages share, run against the built package.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resultFrame, runEntities } from '@metacensus/library-ui'

const field = (name, type = 'string') => ({ name, type })
const entity = (name, ...fields) => ({ name, parent: '', key: [], fields })
const frame = (sha256, ...entities) => ({ version: sha256, sha256, entities })
const run = (...frames) => ({ frames })

test('runEntities holds a field only an earlier frame names, a later frame winning a shared one', () => {
  const entities = runEntities(
    run(
      frame('a', entity('crate', field('tag'), field('count', 'string'))),
      frame(
        'b',
        entity('crate', field('count', 'integer')),
        entity('jar', field('shade')),
      ),
    ),
  )
  assert.deepEqual(
    entities.map((e) => [e.name, e.fields.map((f) => `${f.name}:${f.type}`)]),
    [
      ['crate', ['tag:string', 'count:integer']],
      ['jar', ['shade:string']],
    ],
  )
})

test("runEntities places a re-seen entity last with that frame's parent and key", () => {
  const entities = runEntities(
    run(
      frame(
        'a',
        { ...entity('crate', field('first')), key: ['serial'] },
        entity('jar', field('shade')),
      ),
      frame('b', {
        ...entity('crate', field('second')),
        parent: 'jar',
        key: ['tag'],
      }),
    ),
  )
  assert.deepEqual(
    entities.map((e) => e.name),
    ['jar', 'crate'],
  )
  assert.equal(entities[1].parent, 'jar')
  assert.deepEqual(entities[1].key, ['tag'])
  assert.deepEqual(
    entities[1].fields.map((f) => f.name),
    ['first', 'second'],
  )
})

test('runEntities reads a frame once by its digest, and none for a run with no frame', () => {
  const twice = runEntities(
    run(
      frame('a', entity('crate', field('count'))),
      frame('a', entity('crate', field('count'))),
    ),
  )
  assert.equal(twice.flatMap((e) => e.fields).length, 1)
  assert.deepEqual(runEntities(run()), [])
})

test("resultFrame is the frame of the result's schemaVersion, undefined for an unknown one", () => {
  const found = run(frame('a'), frame('b'))
  assert.equal(resultFrame(found, { schemaVersion: 'b' }), found.frames[1])
  assert.equal(resultFrame(found, { schemaVersion: 'zzz' }), undefined)
})
