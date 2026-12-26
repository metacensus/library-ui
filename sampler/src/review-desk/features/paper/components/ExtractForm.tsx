import {
  Button,
  Choice,
  ErrorState,
  Field,
  Form,
  FormActions,
  Input,
  Label,
  SubmitButton,
  Swap,
} from '@metacensus/library-ui'
import type { PdfAnchor } from '@metacensus/library-ui/pdf'
import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState } from 'react'
import { Controller } from 'react-hook-form'
import { z } from 'zod'
import { useDeskForm } from '../../../form'
import { useRouted } from '../../../link'
import {
  FIELDS,
  type Extraction,
  type Field as ReadField,
  type Paper,
  type Person,
  type Topic,
} from '../../../server/model'
import { nameOf } from '../../../server/people'
import { extract } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'

const schema = z.object({
  field: z.enum(Object.keys(FIELDS) as [ReadField]),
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

/** Records the person's reads of the paper, field by field through the
 *  current protocol's fields, the next one they have not read chosen for
 *  them, at the passage selected in the paper when it is cited; once they
 *  have read every field, the next paper waiting on them. */
export default function ExtractForm({
  topic,
  paper,
  me,
  people,
  fields,
  reads,
  mine,
  next,
  selection,
}: {
  topic: Topic['id']
  paper: Paper['id']
  me: Person['id']
  people: Person[]
  /** The current protocol's fields. */
  fields: ReadField[]
  reads: Extraction[]
  /** The fields the person has read. */
  mine: ReadField[]
  /** The next paper with a field the person has not read. */
  next: Pick<Paper, 'id' | 'cite'> | null
  /** What is selected in the paper now. */
  selection: PdfAnchor | null
}) {
  const write = useWrite(extract)
  const routed = useRouted()
  const valueBox = useRef<HTMLDivElement>(null)
  const [cited, setCited] = useState<PdfAnchor>()
  const unread = (without?: ReadField) =>
    fields.filter((f) => !mine.includes(f) && f !== without)
  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors },
  } = useDeskForm<Reading>({
    resolver: zodResolver(schema),
    defaultValues: { field: unread()[0] ?? fields[0], value: '', page: '' },
  })

  /** Sends one reading; on success the form moves to the next field the
   *  person has not read, with the caret in Value. */
  const record = async (reading: Parameters<typeof write.mutateAsync>[0]) => {
    try {
      await write.mutateAsync(reading)
      // eslint-disable-next-line no-restricted-syntax -- the error state shows below the form
    } catch {
      return
    }
    reset({
      field: unread(reading.field)[0] ?? reading.field,
      value: '',
      page: '',
    })
    setCited(undefined)
    valueBox.current?.querySelector('input')?.focus()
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

  /** What the option says of the field: who has read it. */
  const readBy = (field: ReadField) => {
    if (mine.includes(field)) return 'read by you'
    const other = reads.find((x) => x.field === field && x.by !== me)
    return other
      ? `read by ${nameOf(people, other.by)}, not you`
      : 'not read yet'
  }
  const done = fields.length > 0 && unread().length === 0
  const onward = next
    ? routed({
        to: '/topics/$topic/papers/$paper',
        params: { topic, paper: next.id },
      })
    : routed({ to: '/topics/$topic/papers', params: { topic } })

  return (
    <section className="paper-section" aria-labelledby="paper-extract">
      <h2 id="paper-extract">Extract a value</h2>
      <Swap value={done ? 'done' : 'form'} className="paper-extract-swap">
        {done ? (
          <div className="paper-done">
            <p>You’ve read every field on this paper.</p>
            <Button {...onward.linkProps} href={onward.href}>
              {next ? `Next paper: ${next.cite}` : 'Back to the papers'}
            </Button>
          </div>
        ) : (
          <Form
            className="paper-form"
            onSubmit={(event) => void submit(event)}
            status={
              write.isPending
                ? 'pending'
                : write.isError
                  ? 'failed'
                  : write.isSuccess
                    ? 'done'
                    : 'idle'
            }
          >
            <Controller
              control={control}
              name="field"
              render={({ field }) => (
                <Choice
                  label="Field"
                  name={field.name}
                  ref={field.ref}
                  options={fields.map((value) => ({
                    value,
                    label: FIELDS[value],
                    description: readBy(value),
                  }))}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            <div ref={valueBox}>
              <Field error={errors.value?.message}>
                <Label>Value</Label>
                <Input autoComplete="off" {...register('value')} />
              </Field>
            </div>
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
                  const { page, words } = passageOf(selection)
                  setCited(selection)
                  setValue('page', String(page), { shouldValidate: true })
                  if (!getValues('value').trim() && words)
                    setValue('value', words.trim(), { shouldValidate: true })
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
                <SubmitButton
                  badges={['user-signature']}
                  pendingLabel="Recording"
                  doneLabel="Recorded"
                >
                  Record value
                </SubmitButton>
              }
            />
          </Form>
        )}
      </Swap>
      {write.isError && (
        <ErrorState onRetry={() => record(write.variables)}>
          The value was not recorded: {write.error.message}
        </ErrorState>
      )}
    </section>
  )
}
