// paperNamer's names, run against the built package.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  paperNamer,
  publicationDateText,
  publicationYear,
} from '@metacensus/library-ui'

const person = { family: 'Smith', given: 'Jane A', literal: '' }
const paper = (rest) => ({
  id: rest.id ?? 'p',
  published: { year: '2023', month: 'Mar', day: '4' },
  authors: [person],
  ...rest,
})
const named = (rest, words) => paperNamer([], words)(paper(rest))
const plain = (name) => name.replace('\u00a0', ' ')

test('the year is the published year, else the four digits a medlineDate opens with, else n.d.', () => {
  for (const [published, year] of [
    [{ year: '2021', month: 'Mar', day: '4' }, '2021'],
    [{ year: '2020', season: 'Spring' }, '2020'],
    [{ year: '2021', medlineDate: '2019 Dec-2020 Jan' }, '2021'],
    [{ medlineDate: '2019 Dec-2020 Jan' }, '2019'],
    [{ medlineDate: '2019 Spring' }, '2019'],
    [{ medlineDate: 'Spring 2020' }, 'n.d.'],
    [{ medlineDate: '12345 2018' }, 'n.d.'],
    [{ month: 'Mar', day: '4' }, 'n.d.'],
    [{}, 'n.d.'],
    [undefined, 'n.d.'],
  ])
    assert.equal(
      named({ published }),
      `${year}\u00a0Smith`,
      JSON.stringify(published),
    )
})

test('publicationYear is the year, else the leading four digits of medlineDate, else nothing', () => {
  for (const [date, year] of [
    [{ year: '2021' }, '2021'],
    [{ year: '2021', medlineDate: '2019 Dec-2020 Jan' }, '2021'],
    [{ medlineDate: '2019 Dec-2020 Jan' }, '2019'],
    [{ year: ' ', medlineDate: '2019 Dec-2020 Jan' }, '2019'],
    [{ medlineDate: ' 2018 Fall' }, '2018'],
    [{ medlineDate: 'Spring 2020' }, undefined],
    [{ medlineDate: '12345' }, undefined],
    [{ season: 'Spring' }, undefined],
    [{}, undefined],
    [undefined, undefined],
  ])
    assert.equal(publicationYear(date), year, JSON.stringify(date))
})

test('publicationDateText prints the parts in PubMed order, else the medlineDate, else nothing', () => {
  for (const [date, text] of [
    [{ year: '2021', month: 'Mar', day: '4' }, '2021 Mar 4'],
    [{ year: '2020', season: 'Spring' }, '2020 Spring'],
    [{ year: '2021', month: 'Jun' }, '2021 Jun'],
    [{ year: '2021' }, '2021'],
    [{ month: 'Mar', day: '4' }, 'Mar 4'],
    [{ year: '2021', medlineDate: '2019 Dec-2020 Jan' }, '2021'],
    [{ medlineDate: '2019 Dec-2020 Jan' }, '2019 Dec-2020 Jan'],
    [{ year: '', medlineDate: '2019 Dec-2020 Jan' }, '2019 Dec-2020 Jan'],
    [{ year: ' ', medlineDate: '2019 Dec-2020 Jan' }, '2019 Dec-2020 Jan'],
    [{ year: ' 2021 ', month: ' Mar ' }, '2021 Mar'],
    [{ medlineDate: ' ' }, undefined],
    [{}, undefined],
    [undefined, undefined],
  ])
    assert.equal(publicationDateText(date), text, JSON.stringify(date))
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

test('papers that read alike, ignoring case, are lettered in the order given, and the rest are not', () => {
  const a = paper({ id: 'a' })
  const b = paper({
    id: 'b',
    authors: [{ family: 'SMITH', given: 'W', literal: '' }],
  })
  const c = paper({ id: 'c', published: { year: '2021' } })
  const name = paperNamer([b, c, a])
  assert.deepEqual([a, b, c].map(name).map(plain), [
    '2023b Smith',
    '2023a SMITH',
    '2021 Smith',
  ])
})

test('a paper with no year is lettered after n.d. and a hyphen', () => {
  const a = paper({ id: 'a', published: {} })
  const b = paper({ id: 'b', published: { season: 'Spring' } })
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
    published: { year: '2019' },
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
    plain(named({ published: {}, authors: [] }, words)),
    's.f. Sin título',
  )
  const a = paper({ id: 'a', published: {} })
  const b = paper({ id: 'b', published: {} })
  assert.equal(plain(paperNamer([a, b], words)(b)), 's.f.-b Smith')
})
