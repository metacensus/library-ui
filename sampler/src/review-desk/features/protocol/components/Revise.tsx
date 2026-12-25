import {
  Button,
  Choice,
  Field,
  Input,
  Label,
  StatusLine,
  Textarea,
} from '@metacensus/library-ui'
import { zodResolver } from '@hookform/resolvers/zod'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Controller } from 'react-hook-form'
import { z } from 'zod'
import { useDeskForm } from '../../../form'
import { meQuery } from '../../../server/people'
import { FIELDS, type Field as ReadField } from '../../../server/model'
import { reviseProtocol } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import type { Edition } from '../data/protocol'

const Revision = z.object({
  note: z.string().trim().min(1, 'Say what changed.'),
  methods: z.string().trim().min(1, 'Write the methods.'),
  criteria: z.string().trim().min(1, 'List at least one criterion.'),
  fields: z
    .array(z.enum(Object.keys(FIELDS) as [ReadField, ...ReadField[]]))
    .min(1, 'Read at least one field from each paper.'),
})
type Revision = z.infer<typeof Revision>

const lines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

const sameFields = (a: ReadField[], b: ReadField[]) =>
  a.length === b.length && a.every((f) => b.includes(f))

const startingFrom = (current: Edition): Revision => ({
  note: '',
  methods: current.methods,
  criteria: current.criteria.join('\n'),
  fields: current.fields,
})

export default function Revise({ current }: { current: Edition }) {
  const { data: me } = useSuspenseQuery(meQuery)
  const revise = useWrite(reviseProtocol)
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    recheck,
    formState: { errors },
  } = useDeskForm<Revision>({
    resolver: zodResolver(Revision),
    defaultValues: startingFrom(current),
  })

  const submit = handleSubmit(async (revision) => {
    const criteria = lines(revision.criteria)
    if (
      revision.methods === current.methods &&
      criteria.join('\n') === current.criteria.join('\n') &&
      sameFields(revision.fields, current.fields)
    ) {
      setError('methods', {
        message: 'Change the methods, the criteria or the fields first.',
      })
      return
    }
    try {
      await revise.mutateAsync({
        topic: current.topic,
        by: me.id,
        at: new Date().toISOString(),
        note: revision.note,
        methods: revision.methods,
        criteria,
        fields: revision.fields,
      })
      // eslint-disable-next-line no-restricted-syntax -- the mutation's error state shows below
    } catch {
      return
    }
    reset({ ...revision, note: '' })
  })

  const status = revise.isPending
    ? (['busy', 'Publishing the version'] as const)
    : revise.isError
      ? (['failed', 'Not published. Your revision is still here.'] as const)
      : revise.isSuccess
        ? (['done', 'Version published'] as const)
        : (['idle', `You revise as ${me.name}`] as const)

  return (
    <section>
      <h3>Revise the protocol</h3>
      <form
        noValidate
        className="mc-form"
        onSubmit={submit}
        aria-busy={revise.isPending}
      >
        <Field error={errors.note?.message}>
          <Label>What changed</Label>
          <Input {...register('note')} />
        </Field>
        <Field error={errors.methods?.message}>
          <Label>Methods</Label>
          <Textarea rows={4} {...register('methods')} />
        </Field>
        <Field error={errors.criteria?.message}>
          <Label>Inclusion criteria, one to a line</Label>
          <Textarea rows={5} {...register('criteria')} />
        </Field>
        <Controller
          control={control}
          name="fields"
          render={({ field }) => (
            <Choice
              multiple
              label="Fields read from each paper"
              name={field.name}
              ref={field.ref}
              error={errors.fields?.message}
              options={(Object.keys(FIELDS) as ReadField[]).map((value) => ({
                value,
                label: FIELDS[value],
              }))}
              value={field.value}
              onChange={(fields) => {
                field.onChange(fields)
                recheck('fields')
              }}
            />
          )}
        />
        <div className="review-desk-revise-send">
          <Button type="submit" badges={['user-signature']}>
            Publish version {current.version + 1}
          </Button>
          <StatusLine state={status[0]}>{status[1]}</StatusLine>
        </div>
      </form>
    </section>
  )
}
