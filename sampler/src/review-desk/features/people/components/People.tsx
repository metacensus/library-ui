import {
  ContributorCard,
  CreateButton,
  EntityRef,
  PageHeader,
} from '@metacensus/library-ui'
import { useQuery } from '@tanstack/react-query'
import { useLinkProps } from '@tanstack/react-router'
import { useState } from 'react'
import { link } from '../../../link'
import Screen from '../../../Screen'
import { STAGES, type Stage } from '../../../server/model'
import { contributorsQuery } from '../data/contributors'
import InviteDialog from './InviteDialog'
import './People.css'

const TOPICS_SHOWN = 3

/** A topic a person works on, linked through the router. */
function TopicRef({
  topic,
}: {
  topic: {
    id: string
    title: string
    stage: Stage
    led: boolean
    extracts: boolean
  }
}) {
  const to = link(
    useLinkProps({ to: '/topics/$topic', params: { topic: topic.id } }),
  )
  return (
    <EntityRef
      kind="Topic"
      href={to.href}
      linkProps={to.linkProps}
      status={STAGES[topic.stage]}
      facts={[
        topic.led
          ? 'Leads this topic.'
          : topic.extracts
            ? 'Extracts here.'
            : 'Invited to this topic.',
      ]}
    >
      {topic.title}
    </EntityRef>
  )
}

export default function People() {
  const { data: people = [] } = useQuery(contributorsQuery)
  const [inviting, setInviting] = useState(false)

  return (
    <Screen id="people">
      <PageHeader
        title="People"
        description="Everyone who contributes to these reviews, and the topics they work on."
        actions={
          <CreateButton
            label="Invite person"
            onPress={() => setInviting(true)}
          />
        }
      />
      <ul className="review-desk-people" aria-label="Contributors">
        {people.map((person) => (
          <li key={person.id}>
            <ContributorCard
              name={person.name}
              role={person.role}
              flavor={person.flavor}
              level={2}
            >
              {person.bio || undefined}
            </ContributorCard>
            {person.work.length > 0 && (
              <ul
                className="review-desk-work"
                aria-label={`${person.name}’s work`}
              >
                {person.work.slice(0, TOPICS_SHOWN).map((topic) => (
                  <li key={topic.id}>
                    <TopicRef topic={topic} />
                  </li>
                ))}
                {person.work.length > TOPICS_SHOWN && (
                  <li>and {person.work.length - TOPICS_SHOWN} more</li>
                )}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <InviteDialog open={inviting} onClose={() => setInviting(false)} />
    </Screen>
  )
}
