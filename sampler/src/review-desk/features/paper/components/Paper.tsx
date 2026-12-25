import {
  LoadingState,
  Odometer,
  PageHeader,
  StatusChip,
  type Evidence,
  type Resolution,
} from '@metacensus/library-ui'
import { ReviewLayout, type PdfAnchor } from '@metacensus/library-ui/pdf'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useMemo, useRef, useState } from 'react'
import { useTopicTrail } from '../../../link'
import Screen from '../../../Screen'
import { STAGES } from '../../../server/model'
import { meQuery, peopleQuery } from '../../../server/people'
import { paperQuery } from '../data/paper'
import { evidenceOf } from '../model/evidence'
import Disagreements from './Disagreements'
import ExtractForm from './ExtractForm'
import './Paper.css'
import Value from './Value'
import Values from './Values'

const route = getRouteApi('/topics/$topic/papers/$paper')

/** A paper's PDF beside the work on it, ordered by what blocks: how far the
 *  person has read it, the disagreements between readers, a form to read
 *  the next field, citing what is selected in the paper, and the values
 *  with where each lands; and after the paper, the record of the value
 *  open. */
export default function Paper() {
  const params = route.useParams()
  const trail = useTopicTrail(params.topic)
  const { data } = useQuery(paperQuery(params.topic, params.paper))
  const { data: me } = useQuery(meQuery)
  const { data: people } = useQuery(peopleQuery)
  const evidence = useMemo(
    () => data && people && evidenceOf(data.reads, data.file, people),
    [data, people],
  )

  // Where the pane's reader found each place it has shown, for the list.
  // It starts over with the evidence it was found for.
  const [found, setFound] = useState<{
    evidence?: Evidence
    landed: Record<string, Resolution>
  }>({ landed: {} })
  const kept = (of: typeof found) => (of.evidence === evidence ? of.landed : {})
  const landed = kept(found)
  const [selection, setSelection] = useState<PdfAnchor | null>(null)
  // Once a disagreement shows, its section stays, to say how it was settled.
  const [disputed, setDisputed] = useState(false)
  const extractBox = useRef<HTMLDivElement>(null)

  // Its loader has all three first, so this shows only while they reload.
  if (!data || !me || !people || !evidence) {
    return (
      <Screen id="paper">
        <LoadingState label="Loading the paper" />
      </Screen>
    )
  }
  const { paper, topic, reads, disagreements, held, fields, mine, next } = data
  const settled = disagreements.filter((d) => d.resolved)
  const open = disagreements.filter((d) => !d.resolved)
  if (open.length > 0 && !disputed) setDisputed(true)
  const extracting = topic.stage === 'extracting'
  const stage = STAGES[topic.stage]
  return (
    <Screen id="paper">
      <PageHeader
        breadcrumb={trail(topic.title)}
        title={paper.title}
        status={<StatusChip tone={stage.tone}>{stage.label}</StatusChip>}
        description={`${paper.cite}. Open a value to see where the paper says it.`}
      />
      <ReviewLayout
        className="paper-layout"
        evidence={evidence}
        label="Extraction"
        storageKey="review-desk-paper"
        asideLabel="The value"
        aside={(landing) => (
          <Value
            open={landing}
            reads={reads}
            disagreements={disagreements}
            people={people}
          />
        )}
        onSelect={setSelection}
        onLanded={({ place, resolution }) =>
          setFound((was) => {
            const now = kept(was)
            return now[place] === resolution
              ? was
              : { evidence, landed: { ...now, [place]: resolution } }
          })
        }
      >
        <div className="paper-work">
          <p className="paper-progress">
            You’ve read <Odometer value={mine.length} /> of{' '}
            <Odometer value={fields.length} /> fields ·{' '}
            <Odometer value={open.length} />{' '}
            {open.length === 1 ? 'disagreement' : 'disagreements'} on this paper
          </p>
          {disputed && (
            <Disagreements
              topic={topic.id}
              open={open}
              reads={reads}
              people={people}
              me={me.id}
              held={held}
              stage={topic.stage}
            />
          )}
          {extracting && (
            <div ref={extractBox}>
              <ExtractForm
                key={paper.id}
                topic={topic.id}
                paper={paper.id}
                me={me.id}
                people={people}
                fields={fields}
                reads={reads}
                mine={mine}
                next={next}
                selection={selection}
              />
            </div>
          )}
          <Values
            fields={fields}
            reads={reads}
            settled={settled}
            evidence={evidence}
            landed={landed}
            people={people}
            onExtract={
              extracting
                ? () =>
                    extractBox.current
                      ?.querySelector<HTMLInputElement>('input:checked, input')
                      ?.focus()
                : undefined
            }
          />
          {!extracting && <p>Values are read while a topic is extracting.</p>}
        </div>
      </ReviewLayout>
    </Screen>
  )
}
