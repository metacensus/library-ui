// paperNamer's names, run against the built package.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { paperNamer } from '@metacensus/library-ui'

const person = { family: 'Smith', given: 'Jane A', literal: '' }
const paper = (rest) => ({
  id: rest.id ?? 'p',
  published: '2023 Mar 4',
  authors: [person],
  ...rest,
})
const named = (rest, words) => paperNamer([], words)(paper(rest))
const plain = (name) => name.replace('\u00a0', ' ')

test('the year is the first run of exactly four digits in published, else n.d.', () => {
  for (const [published, year] of [
    ['2021 Mar 4', '2021'],
    ['2021', '2021'],
    ['2021-03', '2021'],
    ['2021-03-04', '2021'],
    ['Spring 2020', '2020'],
    ['2019 Dec-2020 Jan', '2019'],
    ['', 'n.d.'],
    ['Mar 4', 'n.d.'],
    ['12345 2018', '2018'],
  ])
    assert.equal(named({ published }), `${year}\u00a0Smith`, published)
})

test('the author is the first with any name: a person by family, a group by its literal in full, else the given name', () => {
  const author = (family, given, literal) => ({ family, given, literal })
  for (const [authors, name] of [
    [[author('Smith', 'Jane A', '')], 'Smith'],
    [[author('', '', 'WHO')], 'WHO'],
    [[author('', '', 'Sleep Study Group')], 'Sleep Study Group'],
    [[author('', 'Aiyana', '')], 'Aiyana'],
    [[author('', '', ''), author('Chen', 'Wei', '')], 'Chen'],
    [[author('Smith', 'Jane A', ''), author('Chen', 'Wei', '')], 'Smith'],
  ])
    assert.equal(plain(named({ authors })), `2023 ${name}`)
})

test("with no author the title's first three words take its place, and with neither it is Untitled", () => {
  for (const [title, name] of [
    ['Sleep and memory in adults', 'Sleep and memory…'],
    ['Sleep and memory', 'Sleep and memory'],
    ['  Sleep  ', 'Sleep'],
    ['', 'Untitled'],
    [undefined, 'Untitled'],
  ])
    assert.equal(plain(named({ authors: [], title })), `2023 ${name}`, title)
})

test('a non-breaking space joins the year to the author', () => {
  assert.equal(named({}), '2023\u00a0Smith')
})

test('papers that read alike, ignoring case, are lettered in the order given, and the rest are not', () => {
  const a = paper({ id: 'a' })
  const b = paper({
    id: 'b',
    authors: [{ family: 'SMITH', given: 'W', literal: '' }],
  })
  const c = paper({ id: 'c', published: '2021' })
  const name = paperNamer([b, c, a])
  assert.deepEqual([a, b, c].map(name).map(plain), [
    '2023b Smith',
    '2023a SMITH',
    '2021 Smith',
  ])
})

test('a paper with no year is lettered after n.d. and a hyphen', () => {
  const a = paper({ id: 'a', published: '' })
  const b = paper({ id: 'b', published: 'Spring' })
  const name = paperNamer([a, b])
  assert.deepEqual([a, b].map(name).map(plain), [
    'n.d.-a Smith',
    'n.d.-b Smith',
  ])
})

test('an id given twice is one paper, taking one letter, and its first copy names it', () => {
  const a = paper({ id: 'a' })
  const b = paper({ id: 'b' })
  const name = paperNamer([a, a, b])
  assert.deepEqual([a, b].map(name).map(plain), ['2023a Smith', '2023b Smith'])
  assert.equal(plain(paperNamer([a, a])(a)), '2023 Smith')
  const later = paper({
    id: 'a',
    published: '2019',
    authors: [{ family: 'Chen', given: 'Wei', literal: '' }],
  })
  const kept = paperNamer([a, b, later])
  assert.deepEqual([a, later].map(kept).map(plain), [
    '2023a Smith',
    '2023a Smith',
  ])
})

test('a paper outside the set is named unlettered', () => {
  const name = paperNamer([paper({ id: 'a' }), paper({ id: 'b' })])
  assert.equal(plain(name(paper({ id: 'c' }))), '2023 Smith')
})

test('past z the letters run on as aa, ab', () => {
  const papers = Array.from({ length: 28 }, (_, i) => paper({ id: `p${i}` }))
  const name = paperNamer(papers)
  assert.deepEqual([papers[25], papers[26], papers[27]].map(name).map(plain), [
    '2023z Smith',
    '2023aa Smith',
    '2023ab Smith',
  ])
})

test('noYearLabel and untitledLabel say the two words otherwise', () => {
  const words = { noYearLabel: 's.f.', untitledLabel: 'Sin título' }
  assert.equal(
    plain(named({ published: '', authors: [] }, words)),
    's.f. Sin título',
  )
  const a = paper({ id: 'a', published: '' })
  const b = paper({ id: 'b', published: '' })
  assert.equal(plain(paperNamer([a, b], words)(b)), 's.f.-b Smith')
})
