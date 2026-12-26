import {
  Button,
  Choice,
  Field,
  Form,
  FormActions,
  Input,
  Label,
  ListDiff,
  SubmitButton,
  Textarea,
  TextDiff,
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

/** The current version, prefilled, beside a preview of what the revision
 *  changes; publishing it makes the next version, and `onClose` returns to
 *  the read view, after a publish or on Cancel. */
export default function Revise({
  current,
  onClose,
}: {
  current: Edition
  onClose: () => void
}) {
  const { data: me } = useSuspenseQuery(meQuery)
  const revise = useWrite(reviseProtocol)
  const {
    register,
    control,
    handleSubmit,
    watch,
    setError,
    recheck,
    formState: { errors },
  } = useDeskForm<Revision>({
    resolver: zodResolver(Revision),
    defaultValues: startingFrom(current),
  })
  const draft = watch()
  const criteria = lines(draft.criteria)
  const fieldNames = (fields: ReadField[]) => fields.map((f) => FIELDS[f])
  const changed =
    draft.methods.trim() !== current.methods ||
    criteria.join('\n') !== current.criteria.join('\n') ||
    !sameFields(draft.fields, current.fields)

  const submit = handleSubmit(async (revision) => {
    if (!changed) {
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
        criteria: lines(revision.criteria),
        fields: revision.fields,
      })
      // eslint-disable-next-line no-restricted-syntax -- the form says the failure
    } catch {
      return
    }
    onClose()
  })

  return (
    <section aria-labelledby="protocol-revise" className="review-desk-revise">
      <h3 id="protocol-revise">Revise the protocol</h3>
      <Form
        onSubmit={(event) => void submit(event)}
        status={
          revise.isPending ? 'pending' : revise.isError ? 'failed' : 'idle'
        }
        error="Not published. Your revision is still here."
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
        <FormActions
          action={
            <SubmitButton
              badges={['user-signature']}
              pendingLabel="Publishing the version"
              doneLabel="Version published"
            >
              Publish version {current.version + 1}
            </SubmitButton>
          }
          secondaryActions={
            <Button variant="text" onClick={onClose}>
              Cancel
            </Button>
          }
        />
      </Form>
      <section
        aria-labelledby="protocol-preview"
        className="review-desk-preview"
      >
        <h4 id="protocol-preview">
          What version {current.version + 1} changes
        </h4>
        {changed ? (
          <>
            <h5>Methods</h5>
            <p>
              <TextDiff before={current.methods} after={draft.methods.trim()} />
            </p>
            <h5>Inclusion criteria</h5>
            <ListDiff before={current.criteria} after={criteria} />
            <h5>Fields read from each paper</h5>
            <ListDiff
              before={fieldNames(current.fields)}
              after={fieldNames(draft.fields)}
            />
          </>
        ) : (
          <p>Nothing has changed yet.</p>
        )}
      </section>
    </section>
  )
}
