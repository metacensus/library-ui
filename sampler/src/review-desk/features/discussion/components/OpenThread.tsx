import {
  Disclosure,
  Field,
  Form,
  FormActions,
  Input,
  Label,
  Select,
  SubmitButton,
  Textarea,
} from '@metacensus/library-ui'
import { zodResolver } from '@hookform/resolvers/zod'
import { useSuspenseQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { useDeskForm } from '../../../form'
import type { Thread, Topic } from '../../../server/model'
import { meQuery } from '../../../server/people'
import { openThread } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'
import type { Subject } from '../data/discussion'

const Opening = z.object({
  about: z.string().trim().min(1, 'Say what the thread is about.'),
  on: z.string(),
  body: z.string().trim().min(1, 'Write the first comment.'),
})
type Opening = z.infer<typeof Opening>

/** A new thread on the topic, folded under the action that opens it: what it
 *  is about, the paper or protocol version it is on, if any, and its first
 *  comment. `onOpened` is handed the new thread's id. */
export default function OpenThread({
  topic,
  subjects,
  open: startOpen,
  onOpened,
}: {
  topic: Topic['id']
  subjects: Subject[]
  /** Opened at first, as where no thread is yet. */
  open: boolean
  onOpened: (thread: Thread['id']) => void
}) {
  const { data: me } = useSuspenseQuery(meQuery)
  const open = useWrite(openThread)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useDeskForm<Opening>({
    resolver: zodResolver(Opening),
    defaultValues: { about: '', on: '', body: '' },
  })

  const submit = handleSubmit(async ({ about, on, body }) => {
    const subject = subjects.find((s) => s.value === on)?.subject
    try {
      const db = await open.mutateAsync({
        topic,
        by: me.id,
        at: new Date().toISOString(),
        about,
        body,
        ...(subject && { subject }),
      })
      reset()
      onOpened(db.threads.at(-1)!.id)
      // eslint-disable-next-line no-restricted-syntax -- the form says the failure
    } catch {
      return
    }
  })

  return (
    <Disclosure label="Open a thread" defaultOpen={startOpen} set={0}>
      <Form
        onSubmit={(event) => void submit(event)}
        status={
          open.isPending
            ? 'pending'
            : open.isError
              ? 'failed'
              : open.isSuccess
                ? 'done'
                : 'idle'
        }
        error="Not opened. Your thread is still here."
      >
        <Field error={errors.about?.message}>
          <Label>About</Label>
          <Input autoComplete="off" {...register('about')} />
        </Field>
        <Field>
          <Label>On (optional)</Label>
          <Select {...register('on')}>
            <option value="">The topic as a whole</option>
            {subjects.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field error={errors.body?.message}>
          <Label>First comment</Label>
          <Textarea rows={3} {...register('body')} />
        </Field>
        <FormActions
          action={
            <SubmitButton
              pendingLabel="Opening the thread"
              doneLabel="Thread opened"
            >
              Open the thread
            </SubmitButton>
          }
          actionStatus={`You open it as ${me.name}`}
        />
      </Form>
    </Disclosure>
  )
}
