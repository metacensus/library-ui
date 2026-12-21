// The catalogue's papers, all fictional, and the islands that name them: a
// PaperRef reads its name from the PaperNames above it, so each island holds
// both.
import {
  Field,
  Label,
  PaperNames,
  PaperRef,
  Select,
  usePaperName,
  type PaperRefPaper,
} from '@metacensus/library-ui'

const person = (family: string, given: string) => ({
  family,
  given,
  literal: '',
})

export const PAPERS = {
  person: {
    id: 'okafor-2021',
    published: { year: '2021', month: 'Jun' },
    authors: [person('Okafor', 'Ngozi'), person('Chen', 'Wei')],
    title: 'Napping and afternoon attention in shift workers',
    journal: 'J Sleep Res',
    identifiers: [{ scheme: 'DOI', value: '10.1000/xyz120' }],
  },
  group: {
    id: 'sleep-study-group-2019',
    published: { year: '2019', season: 'Spring' },
    authors: [{ family: '', given: '', literal: 'Sleep Study Group' }],
    title: 'A survey of sleep habits across five regions',
    journal: 'Sleep Health',
  },
  anonymous: {
    id: 'sleep-memory-2020',
    published: { medlineDate: '2020 Dec-2021 Jan' },
    authors: [],
    title: 'Sleep and memory in older adults: a review',
  },
  undated: {
    id: 'smith-nd',
    published: {},
    authors: [person('Smith', 'Jane A')],
    title: 'Notes on measuring recall at home',
  },
  first: {
    id: 'smith-2023-recall',
    published: { year: '2023', month: 'Mar', day: '4' },
    authors: [
      person('Smith', 'Jane A'),
      person('Chen', 'Wei'),
      person('Okafor', 'Ngozi'),
      person('Garcia', 'Luis'),
      person('Kim', 'Soo'),
    ],
    title: 'Sleep duration and next-day recall in adults: a cohort study',
    journal: 'J Sleep Res',
    identifiers: [
      { scheme: 'DOI', value: '10.1000/xyz123' },
      { scheme: 'PMID', value: '12345678' },
    ],
  },
  second: {
    id: 'smith-2023-naps',
    published: { year: '2023', month: 'Nov' },
    authors: [person('Smith', 'Rae'), person('Lund', 'Anna')],
    title: 'Short naps and recall: a randomised trial',
    journal: 'Sleep Med',
    identifiers: [{ scheme: 'Pmid', value: '12345679' }],
  },
} satisfies Record<string, PaperRefPaper>

/** The topic's papers, in the order it added them. */
export const TOPIC = Object.values(PAPERS)

/** A PaperRef to each of `shown`, named among the topic's papers. */
export function PaperRefs({ shown }: { shown: (keyof typeof PAPERS)[] }) {
  return (
    <PaperNames papers={TOPIC}>
      {shown.map((key, i) => (
        <span key={key}>
          {i > 0 && ', '}
          <PaperRef paper={PAPERS[key]} href={`#${PAPERS[key].id}`} />
        </span>
      ))}
    </PaperNames>
  )
}

/** Each paper's name as text, in a native select's options. */
function Options() {
  const name = usePaperName()
  return (
    <Field>
      <Label>Paper</Label>
      <Select>
        {TOPIC.map((paper) => (
          <option key={paper.id} value={paper.id}>
            {name(paper)}
          </option>
        ))}
      </Select>
    </Field>
  )
}

export function PaperOptions() {
  return (
    <PaperNames papers={TOPIC}>
      <Options />
    </PaperNames>
  )
}
