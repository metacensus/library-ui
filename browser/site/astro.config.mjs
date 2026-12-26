import react from '@astrojs/react'
import { defineConfig } from 'astro/config'
import routeInventory from '@metacensus/library-ui-astro/route-inventory'

export default defineConfig({
  site: 'https://example.com',
  integrations: [react(), routeInventory()],
  // The pages are served under `script-src 'self'`, so no script is inlined.
  vite: { build: { assetsInlineLimit: 0 } },
})
