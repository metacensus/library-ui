import {
  Button,
  ErrorState,
  Field,
  FormActions,
  Input,
  Label,
  Select,
  StatusLine,
} from '@metacensus/library-ui'
import type { PdfAnchor } from '@metacensus/library-ui/pdf'
import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState } from 'react'
import { z } from 'zod'
import { useDeskForm } from '../../../form'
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

type Selector = PdfAnchor['target']['selector'][number]
const of =
  <T extends string>(type: T) =>
  (s: Selector): s is Extract<Selector, { type: T }> =>
    s.type === type

/** The page a passage starts on, and its words. */
function passageOf({ target: { selector } }: PdfAnchor) {
  return {
    page: selector.find(of('PdfQuadSelector'))?.quads[0]?.page ?? 1,
    words: selector.find(of('TextQuoteSelector'))?.exact ?? '',
  }
}

/** Records one value read from the paper, by the person using the app, at
 *  the passage selected in the paper when it is cited. */
export default function ExtractForm({
  paper,
  me,
  selection,
}: {
  paper: Paper['id']
  me: Person['id']
  /** What is selected in the paper now. */
  selection: PdfAnchor | null
}) {
  const write = useWrite(extract)
  const sending = useRef(false)
  const [cited, setCited] = useState<PdfAnchor>()
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useDeskForm<Reading>({
    resolver: zodResolver(schema),
    defaultValues: { field: 'participants', value: '', page: '' },
  })

  /** Sends one reading, and on success empties the form for the next. */
  const record = async (reading: Parameters<typeof write.mutateAsync>[0]) => {
    if (sending.current) return
    sending.current = true
    try {
      await write.mutateAsync(reading)
      reset({ field: reading.field, value: '', page: '' })
      setCited(undefined)
      // eslint-disable-next-line no-restricted-syntax -- the mutation's error state shows below
    } catch {
      return
    } finally {
      sending.current = false
    }
  }

  const submit = handleSubmit(({ field, value, page }) =>
    record({
      paper,
      field,
      value,
      ...(page && { page: Number(page) }),
      ...(cited && { anchor: cited }),
      by: me,
      at: new Date().toISOString(),
    }),
  )

  return (
    <section className="paper-section" aria-labelledby="paper-extract">
      <h2 id="paper-extract">Extract a value</h2>
      <form
        className="mc-form paper-form"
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
          <Input
            inputMode="numeric"
            autoComplete="off"
            {...register('page', {
              // A page typed over the cited one leaves the passage.
              onChange: (event) =>
                cited &&
                event.target.value !== String(passageOf(cited).page) &&
                setCited(undefined),
            })}
          />
        </Field>
        <div className="paper-cite">
          <Button
            variant="secondary"
            size="compact"
            disabled={!selection}
            // Pressed, it keeps the selection it cites.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (!selection) return
              setCited(selection)
              setValue('page', String(passageOf(selection).page), {
                shouldValidate: true,
              })
            }}
          >
            Cite the selection
          </Button>
          <p>
            {cited
              ? `Cites “${passageOf(cited).words}”`
              : 'Select the value in the paper to cite where it says so.'}
          </p>
        </div>
        <FormActions
          action={
            <Button type="submit" badges={['user-signature']}>
              Record value
            </Button>
          }
        />
      </form>
      {write.isError && (
        <ErrorState onRetry={() => record(write.variables)}>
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
    </section>
  )
}
