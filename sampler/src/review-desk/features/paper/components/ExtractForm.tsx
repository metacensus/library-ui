import {
  Button,
  ErrorState,
  Field,
  Input,
  Label,
  Select,
  StatusLine,
} from '@metacensus/library-ui'
import { zodResolver } from '@hookform/resolvers/zod'
import { useRef } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { FIELDS, type Paper, type Person } from '../../../server/model'
import { extract } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'

const schema = z.object({
  field: z.enum(Object.keys(FIELDS) as [keyof typeof FIELDS]),
  value: z.string().trim().min(1, 'Enter the value as the paper prints it.'),
  page: z
    .string()
    .trim()
    .regex(/^([1-9]\d*)?$/, 'Enter a page number, or leave it empty.'),
})
type Reading = z.infer<typeof schema>

/** Records one value read from the paper, by the person using the app. A value
 *  that differs from another reader's becomes a disagreement below. */
export default function ExtractForm({
  paper,
  me,
}: {
  paper: Paper['id']
  me: Person['id']
}) {
  const write = useWrite(extract)
  const sending = useRef(false)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Reading>({
    resolver: zodResolver(schema),
    defaultValues: { field: 'participants', value: '', page: '' },
  })

  const submit = handleSubmit(async ({ field, value, page }) => {
    if (sending.current) return
    sending.current = true
    try {
      await write.mutateAsync({
        paper,
        field,
        value,
        ...(page && { page: Number(page) }),
        by: me,
        at: new Date().toISOString(),
      })
      reset({ field, value: '', page: '' })
    } catch {
      // `write.error` says so below, and the fields keep what was typed.
    } finally {
      sending.current = false
    }
  })

  return (
    <div className="paper-section" role="group" aria-labelledby="paper-extract">
      <h2 id="paper-extract">Extract a value</h2>
      <form
        className="paper-form"
        noValidate
        aria-busy={write.isPending}
        onSubmit={submit}
      >
        <Field>
          <Label>Field</Label>
          <Select {...register('field')}>
            {Object.entries(FIELDS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field error={errors.value?.message}>
          <Label>Value</Label>
          <Input autoComplete="off" {...register('value')} />
        </Field>
        <Field error={errors.page?.message}>
          <Label>Page (optional)</Label>
          <Input inputMode="numeric" autoComplete="off" {...register('page')} />
        </Field>
        <div>
          <Button type="submit">Record value</Button>
        </div>
      </form>
      {write.isError && (
        <ErrorState>
          The value was not recorded: {write.error.message}
        </ErrorState>
      )}
      <StatusLine
        state={write.isPending ? 'busy' : write.isSuccess ? 'done' : 'idle'}
      >
        {write.isPending
          ? 'Recording'
          : write.isSuccess
            ? 'Recorded'
            : 'Nothing recorded yet'}
      </StatusLine>
    </div>
  )
}
