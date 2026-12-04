import { useState } from 'react'
import {
  Button,
  CheckIcon,
  Chip,
  ChoiceCards,
  CiteThisPage,
  DescriptionList,
  EntityRef,
  IconButton,
  PageHeader,
  SlidersIcon,
  SplitView,
  StatusLine,
  Tabs,
  Tooltip,
  formatBibtex,
  formatRis,
  type Citation,
} from '@metacensus/library-ui'
import { PdfPage, PdfReader } from '@metacensus/library-ui/pdf'
import { pretendSend, useSave } from '../controls/Cards'
import { papers } from '../pdf/papers'
import type { Person, Survey as SurveyData } from './sample'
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
  const [given, ...family] = steward.name.split(' ')
  const citation: Citation = {
    title: survey.name,
    authors: [`${family.join(' ')}, ${given}`],
    date: survey.published,
    publisher: 'Survey desk',
    url: location.href,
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
      <Tabs
        label="View"
        panels={[
          {
            value: 'summary',
            label: 'Summary',
            panel: (
              <SplitView
                className="app-split"
                startLabel="The survey"
                endLabel="The questionnaire's first page"
                storageKey="survey-desk-summary"
                start={
                  <DescriptionList
                    items={[
                      { label: 'Country', value: survey.country },
                      { label: 'Year', value: survey.year },
                      {
                        label: 'Responses',
                        value: survey.responses.toLocaleString('en'),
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
                }
                end={
                  <PdfPage
                    source={source}
                    page={1}
                    label="The questionnaire's first page"
                  />
                }
              />
            ),
          },
          {
            value: 'questionnaire',
            label: 'Questionnaire',
            panel: <PdfReader source={source} className="app-reader" />,
          },
        ]}
      />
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
      <CiteThisPage
        citation={citation}
        risHref={asFile(formatRis(citation))}
        bibHref={asFile(formatBibtex(citation))}
      />
    </>
  )
}
