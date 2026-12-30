import { useRef, useState } from 'react'
import {
  Button,
  Choice,
  Disclosure,
  Field,
  Fieldset,
  Form,
  FormActions,
  Input,
  Label,
  Select,
  StatusLine,
  SubmitButton,
  Textarea,
} from '@metacensus/library-ui'

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** A submit that fails the first time, so the failure and its retry show. */
function useFlaky() {
  const tries = useRef(0)
  return async () => {
    await wait(900)
    if (tries.current++ === 0) throw new Error('The server did not answer.')
  }
}

const send = (
  <SubmitButton pendingLabel="Sending invite" doneLabel="Invite sent">
    Send invite
  </SubmitButton>
)

/** An invite: checked on leaving and on submit, the advanced options folded
 *  with their count, the submit answering in place and failing once. */
export function Invite() {
  const flaky = useFlaky()
  return (
    <Form onSubmit={flaky}>
      <Field messages={{ valueMissing: 'Enter their name.' }}>
        <Label>Name</Label>
        <Input name="name" autoComplete="off" required />
      </Field>
      <Field
        messages={{
          valueMissing: 'Enter their email address.',
          typeMismatch: 'Enter an email address, such as ana@example.org.',
        }}
      >
        <Label>Email</Label>
        <Input name="email" type="email" autoComplete="off" required />
      </Field>
      <Disclosure label="More options">
        <Field>
          <Label>Role</Label>
          <Select name="role" defaultValue="">
            <option value="">Extractor</option>
            <option>Methodologist</option>
            <option>Statistician</option>
          </Select>
        </Field>
        <Field
          optional
          description="Four digits, as on their badge."
          messages={{ patternMismatch: 'Enter four digits.' }}
        >
          <Label>Badge</Label>
          <Input name="badge" inputMode="numeric" pattern="[0-9]{4}" />
        </Field>
      </Disclosure>
      <FormActions
        action={send}
        secondaryActions={
          <Button variant="text" type="reset">
            Cancel
          </Button>
        }
      />
    </Form>
  )
}

/** A required field folded away: a submit opens the fold and focuses it. */
export function FoldedInvalid() {
  return (
    <Form onSubmit={() => wait(600)}>
      <Field>
        <Label>Title</Label>
        <Input name="title" defaultValue="Warfarin and bleeding" />
      </Field>
      <Disclosure label="More options">
        <Field messages={{ valueMissing: 'Name the protocol it follows.' }}>
          <Label>Protocol</Label>
          <Input name="protocol" required />
        </Field>
      </Disclosure>
      <FormActions
        action={
          <SubmitButton pendingLabel="Saving topic" doneLabel="Topic saved">
            Save topic
          </SubmitButton>
        }
      />
    </Form>
  )
}

/** Closed, its label counts the two values set inside. */
export function Counted() {
  return (
    <Disclosure label="Filters">
      <Field>
        <Label>Contains</Label>
        <Input defaultValue="cohort" />
      </Field>
      <Choice
        multiple
        label="Stage"
        options={[
          { value: 'voting', label: 'Voting' },
          { value: 'published', label: 'Published' },
        ]}
        defaultValue={['voting']}
      />
      <Field>
        <Label>Note</Label>
        <Input />
      </Field>
    </Disclosure>
  )
}

export function Open() {
  return (
    <Disclosure label="What counts as a source" defaultOpen>
      <p>A paper, a dataset or a registry entry, each by its own identifier.</p>
    </Disclosure>
  )
}

/** Two regions of Fields, one holding a nested group drawn as its legend. */
export function Regions() {
  return (
    <Form onSubmit={() => wait(600)}>
      <Fieldset legend="Contact" hint="How the reviewers reach you.">
        <Field>
          <Label>Name</Label>
          <Input autoComplete="name" />
        </Field>
        <Field optional>
          <Label>Phone</Label>
          <Input type="tel" autoComplete="tel" />
        </Field>
      </Fieldset>
      <Fieldset legend="Paper">
        <Field>
          <Label>Title</Label>
          <Input />
        </Field>
        <Fieldset legend="Funding">
          <Field optional>
            <Label>Funder</Label>
            <Input />
          </Field>
        </Fieldset>
      </Fieldset>
      <FormActions
        action={
          <SubmitButton pendingLabel="Saving" doneLabel="Saved">
            Save
          </SubmitButton>
        }
      />
    </Form>
  )
}

/** Every slot filled: the primary first, the destructive one at the far end. */
export function Row({ narrow = false }: { narrow?: boolean }) {
  return (
    <div style={narrow ? { inlineSize: '20rem', maxInlineSize: '100%' } : {}}>
      <Form onSubmit={() => wait(900)}>
        <Field>
          <Label>Note</Label>
          <Textarea rows={2} defaultValue="Check the cohort size." />
        </Field>
        <FormActions
          action={
            <SubmitButton pendingLabel="Saving note" doneLabel="Note saved">
              Save note
            </SubmitButton>
          }
          secondaryActions={
            <Button variant="text" type="reset">
              Cancel
            </Button>
          }
          destructiveAction={
            <Button variant="secondary" danger>
              Delete note
            </Button>
          }
        />
      </Form>
    </div>
  )
}

/** The caller holds the state, as a form library's submit needs. */
export function Held() {
  const [status, setStatus] = useState<'idle' | 'pending' | 'done' | 'failed'>(
    'idle',
  )
  return (
    <Form
      status={status}
      error="The server did not answer."
      onSubmit={() => {
        setStatus('pending')
        setTimeout(
          () => setStatus((was) => (was === 'pending' ? 'failed' : was)),
          900,
        )
      }}
    >
      <Field>
        <Label>Topic</Label>
        <Input defaultValue="Statins in the over-75s" />
      </Field>
      <FormActions
        action={
          <SubmitButton pendingLabel="Publishing" doneLabel="Published">
            Publish
          </SubmitButton>
        }
        actionStatus={
          <StatusLine state={status === 'pending' ? 'busy' : 'idle'}>
            {status === 'failed' ? 'Not published yet.' : 'Saved as a draft.'}
          </StatusLine>
        }
      />
    </Form>
  )
}

/** The Form's submit, through a click or Enter. */
export function Submit() {
  return (
    <Form onSubmit={() => wait(900)}>
      <Field>
        <Label>Email</Label>
        <Input type="email" defaultValue="ana@example.org" />
      </Field>
      <FormActions action={send} />
    </Form>
  )
}
