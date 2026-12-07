import {
  Button,
  Field,
  Input,
  Label,
  StatusLine,
  Textarea,
} from '@metacensus/library-ui'
import { zodResolver } from '@hookform/resolvers/zod'
import { useSuspenseQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { meQuery } from '../../../server/people'
import { reviseProtocol } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import type { Edition } from '../data/protocol'

const Revision = z.object({
  note: z.string().trim().min(1, 'Say what changed.'),
  methods: z.string().trim().min(1, 'Write the methods.'),
  criteria: z.string().trim().min(1, 'List at least one criterion.'),
})
type Revision = z.infer<typeof Revision>

const lines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

const startingFrom = (current: Edition): Revision => ({
  note: '',
  methods: current.methods,
  criteria: current.criteria.join('\n'),
})

/** The next version of the protocol, written from the current one. */
export default function Revise({ current }: { current: Edition }) {
  const { data: me } = useSuspenseQuery(meQuery)
  const revise = useWrite(reviseProtocol)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Revision>({
    resolver: zodResolver(Revision),
    defaultValues: startingFrom(current),
  })

  const submit = handleSubmit(async (revision) => {
    const criteria = lines(revision.criteria)
    if (
      revision.methods.trim() === current.methods &&
      criteria.join('\n') === current.criteria.join('\n')
    ) {
      setError('methods', {
        message: 'Change the methods or the criteria first.',
      })
      return
    }
    try {
      await revise.mutateAsync({
        topic: current.topic,
        by: me.id,
        at: new Date().toISOString(),
        note: revision.note.trim(),
        methods: revision.methods.trim(),
        criteria,
      })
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
        className="review-desk-revise"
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
        <div className="review-desk-revise-send">
          <Button type="submit">Publish version {current.version + 1}</Button>
          <StatusLine state={status[0]}>{status[1]}</StatusLine>
        </div>
      </form>
    </section>
  )
}
