import { QueryClient } from '@tanstack/react-query'

// One client, for the app's provider and the router's loaders. A failed load
// shows its ErrorState at once, whose retry asks again.
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
})
