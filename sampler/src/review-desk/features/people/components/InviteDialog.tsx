import {
  Button,
  Chip,
  Combobox,
  Dialog,
  Field,
  FieldError,
  FormActions,
  Input,
  Label,
  Select,
  Textarea,
} from '@metacensus/library-ui'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useDeskForm } from '../../../form'
import { invite } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import { topicsQuery } from '../../topics/data/topics'
import { FLAVORS, inviteSchema, ROLES, type Invite } from './invite'

const EMPTY: Invite = {
  name: '',
  email: '',
  role: 'Extractor',
  flavor: 'quantitative',
  bio: '',
  topics: [],
}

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
    setValue,
    watch,
    formState: { errors },
  } = useDeskForm<Invite>({
    resolver: zodResolver(inviteSchema),
    defaultValues: EMPTY,
  })
  const write = useWrite(invite)
  const { data: topics = [] } = useQuery(topicsQuery)
  const chosen = watch('topics')
  const picker = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [picks, setPicks] = useState(0)
  useEffect(() => {
    if (picks) picker.current?.focus()
  }, [picks])
  const close = () => {
    reset(EMPTY)
    setQuery('')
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
        className="mc-form"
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
          <Label>Topics (optional)</Label>
          <Combobox
            // Emptied while focused, the list would open again over the
            // Chips: a pick mounts a fresh picker, which takes focus closed.
            key={picks}
            ref={picker}
            items={topics.filter((topic) => !chosen.includes(topic.id))}
            itemKey={(topic) => topic.id}
            itemLabel={(topic) => topic.title}
            placeholder="Add a topic"
            value={null}
            inputValue={query}
            onInputChange={setQuery}
            onChange={(id) => {
              if (!id) return
              setValue('topics', [...chosen, id])
              setQuery('')
              setPicks((n) => n + 1)
            }}
          />
          {chosen.length > 0 && (
            <div
              role="group"
              aria-label="Chosen topics"
              className="review-desk-chips"
            >
              {chosen.map((id) => (
                <Chip
                  key={id}
                  removeLabel="Remove topic"
                  onRemove={() => {
                    setValue(
                      'topics',
                      chosen.filter((topic) => topic !== id),
                    )
                    if (chosen.length === 1) picker.current?.focus()
                  }}
                >
                  {topics.find((topic) => topic.id === id)?.title ?? id}
                </Chip>
              ))}
            </div>
          )}
        </Field>
        <Field>
          <Label>Bio (optional)</Label>
          <Textarea rows={3} {...register('bio')} />
        </Field>
        {write.error && (
          <FieldError role="alert">{write.error.message}</FieldError>
        )}
        <FormActions
          className="review-desk-form-actions"
          action={
            <Button type="submit" disabled={write.isPending}>
              {write.isPending ? 'Sending invite' : 'Send invite'}
            </Button>
          }
        />
      </form>
    </Dialog>
  )
}
