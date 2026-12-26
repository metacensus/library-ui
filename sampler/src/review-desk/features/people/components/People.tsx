import {
  ContributorCard,
  CreateButton,
  Disclosure,
  EntityRef,
  PageHeader,
  Stagger,
  cn,
  useToast,
} from '@metacensus/library-ui'
import { useQuery } from '@tanstack/react-query'
import { useLinkProps } from '@tanstack/react-router'
import { useState } from 'react'
import { link } from '../../../link'
import Screen from '../../../Screen'
import { STAGES, type Person } from '../../../server/model'
import { contributorsQuery, type Contributor } from '../data/contributors'
import InviteDialog from './InviteDialog'
import './People.css'

const TOPICS_SHOWN = 3

/** A topic a person works on, linked through the router. */
function TopicRef({ topic }: { topic: Contributor['work'][number] }) {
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

const topicItems = (work: Contributor['work']) =>
  work.map((topic) => (
    <li key={topic.id}>
      <TopicRef topic={topic} />
    </li>
  ))

export default function People() {
  const { data: people = [] } = useQuery(contributorsQuery)
  const [inviting, setInviting] = useState(false)
  // Each opening is a fresh form.
  const [opens, setOpens] = useState(0)
  // The person just invited, whose card arrives at its place.
  const [invited, setInvited] = useState<Person['email'] | null>(null)
  const toast = useToast()

  return (
    <Screen id="people">
      <PageHeader
        title="People"
        description="Everyone who contributes to these reviews, and the topics they work on."
        action={
          <CreateButton
            label="Invite a person"
            onPress={() => {
              setOpens((n) => n + 1)
              setInviting(true)
            }}
          />
        }
      />
      <Stagger as="ul" className="review-desk-people" aria-label="Contributors">
        {people.map((person) => {
          const rest = person.work.length - TOPICS_SHOWN
          return (
            <li
              key={person.id}
              className={cn(
                person.email === invited && 'mc-rise review-desk-invited',
              )}
            >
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
                  {topicItems(person.work.slice(0, TOPICS_SHOWN))}
                  {rest > 0 && (
                    <li>
                      <Disclosure
                        label={`Show ${rest} more ${rest === 1 ? 'topic' : 'topics'}`}
                      >
                        <ul className="review-desk-work">
                          {topicItems(person.work.slice(TOPICS_SHOWN))}
                        </ul>
                      </Disclosure>
                    </li>
                  )}
                </ul>
              )}
            </li>
          )
        })}
      </Stagger>
      <InviteDialog
        key={opens}
        open={inviting}
        onClose={() => setInviting(false)}
        onInvited={(email) => {
          setInvited(email)
          toast.show({ title: `Invite sent to ${email}`, tone: 'positive' })
        }}
      />
    </Screen>
  )
}
