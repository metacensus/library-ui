import { useRouter, type ToOptions } from '@tanstack/react-router'

/** Builds a route's href, `/app/#/topics/t-1`, for an element that takes one. */
export function useHref() {
  const router = useRouter()
  return (to: ToOptions) =>
    router.history.createHref(router.buildLocation(to).href)
}
