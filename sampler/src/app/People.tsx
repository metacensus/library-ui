import { useState, type SubmitEvent } from 'react'
import {
  Button,
  ContributorCard,
  ContributorFlavorKey,
  Drawer,
  Field,
  Input,
  Label,
  LoadingState,
  Notice,
  SearchInput,
  Select,
} from '@metacensus/library-ui'
import type { Person } from './sample'

const ROLES = ['Analyst', 'Field lead', 'Engineer', 'Survey steward']

export default function People({ people }: { people?: Person[] }) {
  const [query, setQuery] = useState('')
  const [inviting, setInviting] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')
  const shown = people?.filter((p) =>
    `${p.name} ${p.role}`.toLowerCase().includes(query.trim().toLowerCase()),
  )

  const invite = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email'))
    if (!/^[^\s@]+@[^\s@]+$/.test(email)) {
      setError('Enter an email address, as name@example.org.')
      return
    }
    setError('')
    setInviting(false)
    setSent(
      `An invite to ${email} is ready. This is a sample: nothing was sent.`,
    )
  }

  return (
    <>
      <h1>People</h1>
      {sent && <Notice tone="success">{sent}</Notice>}
      <div className="app-toolbar">
        <SearchInput label="Find a person" onChange={setQuery} />
        <Button onClick={() => setInviting(true)}>Invite</Button>
      </div>
      <ContributorFlavorKey />
      {shown ? (
        <ul role="list" className="app-people">
          {shown.map((p) => (
            <li key={p.id}>
              <ContributorCard
                name={p.name}
                role={p.role}
                flavor={p.flavor}
                level={2}
              >
                {p.bio}
              </ContributorCard>
            </li>
          ))}
        </ul>
      ) : (
        <LoadingState />
      )}
      {shown?.length === 0 && <p>No one matches “{query}”.</p>}
      <Drawer
        title="Invite a person"
        open={inviting}
        onClose={() => setInviting(false)}
      >
        <form noValidate onSubmit={invite} className="app-form">
          <Field error={error}>
            <Label>Email</Label>
            <Input name="email" type="email" autoComplete="off" />
          </Field>
          <Field>
            <Label>Role</Label>
            <Select name="role">
              {ROLES.map((role) => (
                <option key={role}>{role}</option>
              ))}
            </Select>
          </Field>
          <Button type="submit">Send invite</Button>
        </form>
      </Drawer>
    </>
  )
}
