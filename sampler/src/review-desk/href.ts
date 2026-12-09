import { useRouter, type ToOptions } from '@tanstack/react-router'

/** Builds a route's href, `/app/#/topics/t-1`, for an element that takes one. */
export function useHref() {
  const router = useRouter()
  return (to: ToOptions) =>
    router.history.createHref(router.buildLocation(to).href)
}

/** Builds the breadcrumb of a screen under a topic: Topics, then the topic. */
export function useTopicTrail() {
  const href = useHref()
  return (topic: { id: string; title: string }) => [
    { href: href({ to: '/topics' }), label: 'Topics' },
    {
      href: href({ to: '/topics/$topic', params: { topic: topic.id } }),
      label: topic.title,
    },
  ]
}
