import react from '@astrojs/react'
import { defineConfig } from 'astro/config'
import { env } from 'node:process'
import routeInventory from '@metacensus/library-ui-astro/route-inventory'

export default defineConfig({
  site: 'https://example.com',
  integrations: [react(), routeInventory()],
  // The pages are served under `script-src 'self'`, so no script is inlined.
  // scripts/browser-measure.mjs maps the coverage it records through the source maps.
  vite: {
    build: { assetsInlineLimit: 0, sourcemap: Boolean(env.MEASURE_DIR) },
  },
})
