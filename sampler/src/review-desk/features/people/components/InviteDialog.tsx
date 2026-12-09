import {
  Button,
  Dialog,
  Field,
  FieldError,
  Input,
  Label,
  Select,
  Textarea,
} from '@metacensus/library-ui'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { invite } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import { FLAVORS, inviteSchema, ROLES, type Invite } from './invite'

const EMPTY: Invite = {
  name: '',
  email: '',
  role: 'Extractor',
  flavor: 'quantitative',
  bio: '',
}

/** The form that adds a person to the contributors. */
export default function InviteDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Invite>({
    resolver: zodResolver(inviteSchema),
    defaultValues: EMPTY,
  })
  const write = useWrite((db, person: Invite) => invite(db, person))
  const close = () => {
    reset(EMPTY)
    write.reset()
    onClose()
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      busy={write.isPending}
      title="Invite a contributor"
    >
      <form
        noValidate
        aria-busy={write.isPending}
        onSubmit={handleSubmit((person) =>
          write.mutate(person, { onSuccess: close }),
        )}
      >
        <Field error={errors.name?.message}>
          <Label>Name</Label>
          <Input autoComplete="off" {...register('name')} />
        </Field>
        <Field error={errors.email?.message}>
          <Label>Email</Label>
          <Input type="email" autoComplete="off" {...register('email')} />
        </Field>
        <Field>
          <Label>Role</Label>
          <Select {...register('role')}>
            {ROLES.map((role) => (
              <option key={role}>{role}</option>
            ))}
          </Select>
        </Field>
        <Field>
          <Label>Work</Label>
          <Select {...register('flavor')}>
            {FLAVORS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field>
          <Label>Bio (optional)</Label>
          <Textarea rows={3} {...register('bio')} />
        </Field>
        {write.error && (
          <FieldError role="alert">{write.error.message}</FieldError>
        )}
        <div className="review-desk-form-actions">
          <Button type="submit" disabled={write.isPending}>
            {write.isPending ? 'Inviting' : 'Invite'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
