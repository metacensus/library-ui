import {
  Button,
  ContributorCard,
  EntityRef,
  PageHeader,
} from '@metacensus/library-ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useHref } from '../../../href'
import Screen from '../../../Screen'
import { STAGES } from '../../../server/model'
import { contributorsQuery } from '../data/contributors'
import InviteDialog from './InviteDialog'
import './People.css'

/** How many of a person's topics show under their card. */
const SHOWN = 3

export default function People() {
  const href = useHref()
  const { data: people = [] } = useQuery(contributorsQuery)
  const [inviting, setInviting] = useState(false)

  return (
    <Screen id="people">
      <PageHeader
        title="People"
        description="Everyone who contributes to these reviews, and the topics they work on."
        actions={<Button onClick={() => setInviting(true)}>Invite</Button>}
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
                {person.work.slice(0, SHOWN).map((topic) => (
                  <li key={topic.id}>
                    <EntityRef
                      kind="Topic"
                      href={href({
                        to: '/topics/$topic',
                        params: { topic: topic.id },
                      })}
                      status={STAGES[topic.stage]}
                      facts={[
                        topic.led ? 'Leads this topic.' : 'Extracts here.',
                      ]}
                    >
                      {topic.title}
                    </EntityRef>
                  </li>
                ))}
                {person.work.length > SHOWN && (
                  <li>and {person.work.length - SHOWN} more</li>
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
