import { ToastProvider } from '@metacensus/library-ui'
import { configurePdf } from '@metacensus/library-ui/pdf'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { queryClient } from './queries'
import { router } from './router'
import './app.css'

configurePdf({ assets: '/pdf-assets/' })

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  )
}
