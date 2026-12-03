import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.HARNESS_PORT ?? 5919)

export default defineConfig({
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
  ],
  webServer: [
    {
      // The next port serves the layout components composed in an Astro site, as the README shows.
      command: `node ../scripts/pdf-corpus.mjs && astro build --root site && node serve.mjs ${port}`,
      url: `http://localhost:${port}`,
    },
    {
      // The port after that serves the built sampler, never its dev server.
      command: `node ../packages/library-ui/scripts/pdf-assets.mjs ../sampler/public/pdf-assets && node ../scripts/sampler-papers/main.mjs ../sampler/public/papers && node ../scripts/sketch-paper.mjs ../sampler/public/sketches && astro build --root ../sampler && astro preview --ignore-lock --root ../sampler --port ${port + 2}`,
      url: `http://localhost:${port + 2}`,
    },
  ],
})
