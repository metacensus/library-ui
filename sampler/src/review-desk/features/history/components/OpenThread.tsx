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
import { z } from 'zod'
import { useDeskForm } from '../../../form'
import type { Topic } from '../../../server/model'
import { meQuery } from '../../../server/people'
import { openThread } from '../../../server/rules'
import { useWrite } from '../../../server/useWrite'

const Opening = z.object({
  about: z.string().trim().min(1, 'Say what the thread is about.'),
  body: z.string().trim().min(1, 'Write the first comment.'),
})
type Opening = z.infer<typeof Opening>

/** A new thread on the topic. */
export default function OpenThread({ topic }: { topic: Topic['id'] }) {
  const { data: me } = useSuspenseQuery(meQuery)
  const open = useWrite(openThread)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useDeskForm<Opening>({
    resolver: zodResolver(Opening),
  })

  const submit = handleSubmit(async ({ about, body }) => {
    try {
      await open.mutateAsync({
        topic,
        by: me.id,
        at: new Date().toISOString(),
        about,
        body,
      })
      // eslint-disable-next-line no-restricted-syntax -- the mutation's error state shows below
    } catch {
      return
    }
    reset()
  })

  const status = open.isPending
    ? (['busy', 'Opening the thread'] as const)
    : open.isError
      ? (['failed', 'Not opened. Your thread is still here.'] as const)
      : open.isSuccess
        ? (['done', 'Thread opened'] as const)
        : (['idle', `You open it as ${me.name}`] as const)

  return (
    <section aria-labelledby="history-open">
      <h3 id="history-open">Open a thread</h3>
      <form
        noValidate
        className="mc-form"
        onSubmit={submit}
        aria-busy={open.isPending}
      >
        <Field error={errors.about?.message}>
          <Label>About</Label>
          <Input {...register('about')} />
        </Field>
        <Field error={errors.body?.message}>
          <Label>First comment</Label>
          <Textarea rows={3} {...register('body')} />
        </Field>
        <div className="review-desk-opening-send">
          <Button type="submit">Open the thread</Button>
          <StatusLine state={status[0]}>{status[1]}</StatusLine>
        </div>
      </form>
    </section>
  )
}
