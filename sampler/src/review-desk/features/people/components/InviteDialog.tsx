import {
  Button,
  Choice,
  Combobox,
  Dialog,
  Disclosure,
  Field,
  Fieldset,
  FormActions,
  Input,
  Label,
  SubmitButton,
  Textarea,
} from '@metacensus/library-ui'
import { useQuery } from '@tanstack/react-query'
import { useRef } from 'react'
import { invite } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import { topicsQuery } from '../../topics/data/topics'
import { FLAVORS, inviteSchema, ROLES } from './invite'

const NAME = {
  valueMissing: 'Enter their name.',
  patternMismatch: 'Enter their name.',
}
const EMAIL = {
  valueMissing: 'Enter an email address, such as name@example.org.',
  typeMismatch: 'Enter an email address, such as name@example.org.',
}

/** A form in a dialog that invites a person: who they are, their part in
 *  the reviews, and, if wanted, a bio. Mounted fresh for each opening. */
export default function InviteDialog({
  open,
  onClose,
  onInvited,
}: {
  open: boolean
  onClose: () => void
  /** Called with their email once the dialog has closed on a sent invite. */
  onInvited: (email: string) => void
}) {
  const write = useWrite(invite)
  const topics = useQuery(topicsQuery)
  const sent = useRef<string | null>(null)

  return (
    <Dialog
      open={open}
      onClose={() => {
        onClose()
        if (sent.current) onInvited(sent.current)
      }}
      title="Invite a contributor"
      onSubmit={(_, data) => {
        const parsed = inviteSchema.safeParse({
          name: data.get('name'),
          email: data.get('email'),
          role: data.get('role'),
          flavor: data.get('flavor'),
          bio: data.get('bio') ?? '',
          topics: data.getAll('topics'),
        })
        if (!parsed.success)
          return Promise.reject(new Error(parsed.error.issues[0]!.message))
        return write.mutateAsync(parsed.data).then(() => {
          sent.current = parsed.data.email
        })
      }}
      footer={
        <FormActions
          action={
            <SubmitButton pendingLabel="Sending invite" doneLabel="Invite sent">
              Send invite
            </SubmitButton>
          }
          secondaryActions={
            <Button variant="text" onClick={onClose}>
              Cancel
            </Button>
          }
        />
      }
    >
      <Fieldset legend="Who">
        <Field messages={NAME}>
          <Label>Name</Label>
          <Input name="name" required pattern=".*\S.*" autoComplete="off" />
        </Field>
        <Field messages={EMAIL}>
          <Label>Email</Label>
          <Input name="email" type="email" required autoComplete="off" />
        </Field>
      </Fieldset>
      <Fieldset legend="Their part">
        <Choice
          label="Role"
          name="role"
          defaultValue="Extractor"
          options={ROLES.map(({ value, description }) => ({
            value,
            label: value,
            description,
          }))}
        />
        <Choice
          label="Work"
          name="flavor"
          defaultValue="quantitative"
          options={FLAVORS}
        />
        <Field optional>
          <Label>Topics</Label>
          <Combobox
            multiple
            name="topics"
            items={topics.data ?? []}
            itemKey={(topic) => topic.id}
            itemLabel={(topic) => topic.title}
            placeholder="Add a topic"
            removeLabel="Remove topic"
            loading={topics.isPending}
            loadError={topics.isError ? 'The topics did not load.' : undefined}
            onRetry={() => void topics.refetch()}
          />
        </Field>
      </Fieldset>
      <Fieldset legend="About them">
        <Disclosure label="Add a bio">
          <Field optional>
            <Label>Bio</Label>
            <Textarea name="bio" rows={3} />
          </Field>
        </Disclosure>
      </Fieldset>
    </Dialog>
  )
}
