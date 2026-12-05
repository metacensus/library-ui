import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type SubmitEvent,
} from 'react'
import {
  Backlinks,
  Button,
  CheckIcon,
  Chip,
  ChoiceCards,
  CiteThisPage,
  Compare,
  DescriptionList,
  EntityRef,
  Field,
  IconButton,
  Input,
  Label,
  PageHeader,
  Select,
  SlidersIcon,
  SourceRef,
  SplitView,
  StatusLine,
  Tabs,
  Textarea,
  Tooltip,
  differingFields,
  formatBibtex,
  formatRis,
  type Citation,
  type CompareField,
  type CompareResolution,
} from '@metacensus/library-ui'
import {
  AuditLayout,
  PdfPage,
  PdfReader,
  ReadingLayout,
  ReviewLayout,
  type PdfMark,
} from '@metacensus/library-ui/pdf'
import { pretendSend, useSave } from '../controls/Cards'
import { papers } from '../pdf/papers'
import { firstPage } from '../pdf/shared'
import {
  LICENCES,
  evidenceOf,
  savedFirst,
  type Person,
  type Survey as SurveyData,
} from './sample'
import { History } from './History'
import { RegionRates } from './RegionRates'
import { STATUS_FAMILY } from './Surveys'

const VERDICTS = [
  {
    value: 'ready',
    label: 'Ready to cite',
    description: 'Its questionnaire and its summary agree.',
    tone: 'positive',
  },
  {
    value: 'caveat',
    label: 'Cite with a caveat',
    description: 'Usable, but say what the questionnaire leaves out.',
    tone: 'caution',
  },
  {
    value: 'hold',
    label: 'Do not cite yet',
    description: 'The summary and the questionnaire disagree.',
    tone: 'problem',
  },
] as const

/** A citation file, written in the browser: an app with no server to serve it. */
const asFile = (text: string) =>
  `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`

export default function Survey({
  survey,
  people,
}: {
  survey: SurveyData
  people: Person[]
}) {
  const [checked, setChecked] = useState(false)
  const [verdict, setVerdict] = useState<
    (typeof VERDICTS)[number]['value'] | null
  >(null)
  const [send] = useState(() => pretendSend())
  const save = useSave(send)
  const steward = people.find((p) => p.id === survey.steward)!
  const paper = papers.find((p) => p.id === survey.paper)!
  const source = { url: `/papers/${paper.file}`, sha256: paper.sha256 }
  const evidence = useMemo(() => evidenceOf(survey), [survey])
  const [view, setView] = useState<
    'summary' | 'report' | 'audit' | 'questionnaire' | 'details'
  >('summary')
  const [opened, setOpened] = useState<string>()
  const [citing, setCiting] = useState<string>()
  const cited = evidence.places.find((place) => place.id === citing)
  const tabs = useRef<HTMLDivElement>(null)
  const switched = useRef(false)
  const marks = useMemo(
    () =>
      evidence.places.flatMap((place): PdfMark[] => {
        if (!place.anchor) return []
        const labels = new Set(
          evidence.links
            .filter((link) => link.place === place.id)
            .map(
              ({ subject }) =>
                evidence.subjects.find((s) => s.id === subject)!.label,
            ),
        )
        return [
          { id: place.id, anchor: place.anchor, label: [...labels].join(', ') },
        ]
      }),
    [evidence],
  )
  const openInSummary = (subject: string) => {
    switched.current = true
    setOpened(subject)
    setView('summary')
  }
  // The Questionnaire panel hides with the row that was activated in it.
  useEffect(() => {
    if (!switched.current) return
    switched.current = false
    tabs.current
      ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.focus()
  }, [view])
  const ref = (subject: string, text: string | number) => (
    <SourceRef evidence={evidence} subject={subject}>
      {String(text)}
    </SourceRef>
  )
  const note = (subject: string, n: number) => (
    <SourceRef
      evidence={evidence}
      subject={subject}
      look="note"
      label={`Note ${n}`}
    >
      {String(n)}
    </SourceRef>
  )
  const [given, ...family] = steward.name.split(' ')
  const citation: Citation = {
    title: survey.name,
    authors: [`${family.join(' ')}, ${given}`],
    date: survey.published,
    publisher: 'Survey desk',
    url: `${location.origin}${location.pathname}#/surveys/${survey.id}`,
  }

  return (
    <>
      <PageHeader
        title={survey.name}
        breadcrumb={[{ href: '#/surveys', label: 'Surveys' }]}
        status={
          <Chip family={STATUS_FAMILY[survey.status]}>{survey.status}</Chip>
        }
        description="Check the summary, then read the questionnaire before you cite it."
        actions={
          <>
            <Tooltip label="Settings">
              <a href="#/settings">
                <SlidersIcon />
              </a>
            </Tooltip>
            <IconButton
              icon={<CheckIcon />}
              label="Mark as checked"
              pressed={checked}
              onClick={() => setChecked(!checked)}
            />
          </>
        }
      />
      <div ref={tabs}>
        <Tabs
          label="View"
          value={view}
          onChange={setView}
          panels={[
            {
              value: 'summary',
              label: 'Summary',
              panel: (
                <>
                  <ReviewLayout
                    evidence={evidence}
                    label="The survey"
                    storageKey="survey-desk-summary"
                    className="app-split"
                    open={opened}
                    onOpenChange={setOpened}
                  >
                    <DescriptionList
                      items={[
                        {
                          label: 'Country',
                          value: ref('country', survey.country),
                        },
                        { label: 'Year', value: ref('year', survey.year) },
                        {
                          label: 'Responses',
                          value: ref(
                            'responses',
                            survey.responses.toLocaleString('en'),
                          ),
                        },
                        {
                          label: 'Weighted to',
                          value: ref('weighting', `the ${survey.year} census`),
                        },
                        { label: 'Licence', value: survey.licence },
                        {
                          label: 'Steward',
                          value: (
                            <EntityRef
                              href="#/people"
                              kind="Person"
                              facts={[steward.role]}
                            >
                              {steward.name}
                            </EntityRef>
                          ),
                        },
                        { label: 'Published', value: survey.published },
                      ]}
                    />
                  </ReviewLayout>
                  <section className="app-rates">
                    <h2>
                      Response rate by region, with 95% confidence interval
                    </h2>
                    <RegionRates survey={survey} />
                  </section>
                </>
              ),
            },
            {
              value: 'report',
              label: 'Report',
              panel: (
                <ReadingLayout evidence={evidence}>
                  <p>
                    The survey ran in {survey.year}.{note('year', 1)} It reached{' '}
                    {survey.responses.toLocaleString('en')} respondents,
                    {note('responses', 2)} weighted to the {survey.year} census.
                    {note('weighting', 3)}
                  </p>
                </ReadingLayout>
              ),
            },
            {
              value: 'audit',
              label: 'Audit',
              panel: (
                <AuditLayout
                  evidence={evidence}
                  label="The survey's facts"
                  level={2}
                  storageKey="survey-desk-audit"
                  className="app-split"
                />
              ),
            },
            {
              value: 'questionnaire',
              label: 'Questionnaire',
              panel: (
                <SplitView
                  className="app-split"
                  startLabel="The questionnaire"
                  endLabel="What cites the mark"
                  storageKey="survey-desk-questionnaire"
                  start={
                    <PdfReader
                      source={source}
                      marks={marks}
                      onMarkActivate={setCiting}
                      className="app-reader"
                    />
                  }
                  end={
                    <div
                      style={{
                        display: 'grid',
                        gap: '0.75rem',
                        padding: '0.75rem',
                      }}
                    >
                      {cited?.anchor ? (
                        <>
                          <Backlinks
                            evidence={evidence}
                            label="Cited by"
                            place={cited.id}
                            onOpen={openInSummary}
                          />
                          <PdfPage
                            source={source}
                            page={firstPage(cited.anchor)}
                            crop={cited.anchor}
                            label="The marked passage"
                          />
                        </>
                      ) : (
                        <p>Activate a mark to see what cites it.</p>
                      )}
                    </div>
                  }
                />
              ),
            },
            {
              value: 'details',
              label: 'Edit details',
              panel: <EditDetails survey={survey} />,
            },
          ]}
        />
      </div>
      <div style={{ display: 'grid', gap: '0.75rem' }}>
        <ChoiceCards
          label="Can this survey be cited?"
          name="verdict"
          options={VERDICTS}
          value={verdict}
          onChange={setVerdict}
          onCommit={save.commit}
          aria-describedby="survey-verdict-status"
        />
        <StatusLine
          id="survey-verdict-status"
          state={save.state}
          fix={
            <Button variant="secondary" onClick={save.retry}>
              Try again
            </Button>
          }
        >
          {
            {
              idle: 'Choose a card; it saves when you settle on it.',
              busy: 'Saving your verdict.',
              done: 'Saved. Your verdict is up to date.',
              failed:
                'Not saved: the connection dropped. Your choice is still here.',
            }[save.state]
          }
        </StatusLine>
      </div>
      <History survey={survey} me={people[0]!} />
      <CiteThisPage
        citation={citation}
        risHref={asFile(formatRis(citation))}
        bibHref={asFile(formatBibtex(citation))}
      />
    </>
  )
}

type Details = Pick<SurveyData, 'name' | 'licence' | 'note'>

const compared = (mine: Details, theirs: Details): CompareField[] => [
  {
    id: 'name',
    label: 'Name',
    kind: 'value',
    values: [mine.name, theirs.name],
  },
  {
    id: 'licence',
    label: 'Licence',
    kind: 'value',
    values: [mine.licence, theirs.licence],
  },
  { id: 'note', label: 'Note', kind: 'text', values: [mine.note, theirs.note] },
]

/** The survey's details, edited and saved. The sample's other steward saved
 *  them first, so the first save is refused, and Compare resolves the two. */
function EditDetails({ survey }: { survey: SurveyData }) {
  const first = savedFirst(survey)
  const [saved, setSaved] = useState<Details>(first.survey)
  const [read, setRead] = useState<Details>(survey)
  const [mine, setMine] = useState(read)
  const [line, setLine] = useState<'idle' | 'refused' | 'unresolved' | 'done'>(
    'idle',
  )
  const [resolution, setResolution] = useState<CompareResolution>()
  const refused = useRef<HTMLHeadingElement>(null)
  const comparing = resolution !== undefined
  const fields = useMemo(() => compared(mine, saved), [mine, saved])
  const left = differingFields(fields).filter((id) => !resolution?.[id]).length
  useEffect(() => refused.current?.focus(), [comparing])

  const store = (details: Details) => {
    setSaved(details)
    setRead(details)
    setMine(details)
    setResolution(undefined)
    setLine('done')
  }
  const save = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (resolution) {
      if (left > 0) return setLine('unresolved')
      const kept = (key: keyof Details) =>
        (resolution[key] === 'a' ? mine : saved)[key]
      return store({
        name: kept('name'),
        licence: kept('licence'),
        note: kept('note'),
      })
    }
    if (read === saved || differingFields(fields).length === 0)
      return store(mine)
    setLine('refused')
  }
  const edit =
    (key: keyof Details) =>
    ({ target }: ChangeEvent<{ value: string }>) => {
      setMine({ ...mine, [key]: target.value })
      setLine('idle')
    }

  return (
    <form noValidate onSubmit={save} className="app-form">
      {comparing ? (
        <>
          <h2 ref={refused} tabIndex={-1}>
            Your save was refused
          </h2>
          <Compare
            versions={[
              { name: 'Yours, not saved', pick: 'Mine', only: 'only in yours' },
              {
                name: `${first.by.name}’s, saved at ${first.at}`,
                pick: 'Theirs',
                only: 'only in theirs',
              },
            ]}
            fields={fields}
            value={resolution}
            onChange={(next) => {
              setResolution(next)
              setLine('idle')
            }}
            level={3}
            keepAll={['Keep all mine', 'Take all theirs']}
          />
        </>
      ) : (
        <>
          <Field>
            <Label>Name</Label>
            <Input value={mine.name} onChange={edit('name')} />
          </Field>
          <Field>
            <Label>Licence</Label>
            <Select value={mine.licence} onChange={edit('licence')}>
              {LICENCES.map((licence) => (
                <option key={licence}>{licence}</option>
              ))}
            </Select>
          </Field>
          <Field>
            <Label>Note</Label>
            <Textarea rows={4} value={mine.note} onChange={edit('note')} />
          </Field>
        </>
      )}
      <div className="app-save">
        <Button type="submit">Save</Button>
        <StatusLine
          state={line === 'refused' || line === 'unresolved' ? 'failed' : line}
          fix={
            line === 'refused' && (
              <Button
                variant="secondary"
                onClick={() => {
                  setResolution({})
                  setLine('idle')
                }}
              >
                Compare with theirs
              </Button>
            )
          }
        >
          {line === 'refused'
            ? `Not saved: ${first.by.name} saved this survey at ${first.at}. Your edits are still here.`
            : line === 'unresolved'
              ? `Not saved: keep a version of each field first. ${left} still ${left === 1 ? 'differs' : 'differ'}.`
              : line === 'done'
                ? 'Saved.'
                : 'Not saved yet.'}
        </StatusLine>
      </div>
    </form>
  )
}
