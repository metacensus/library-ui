import { defineConfig, devices } from '@playwright/test'
import { createHash } from 'node:crypto'
import { connect, createServer } from 'node:net'

const answers = (port: number, host: string) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(port, host)
      .once('connect', () => {
        socket.destroy()
        resolve(true)
      })
      .once('error', () => resolve(false))
  })

const cannotBind = (port: number, host: string) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
      .once('error', (error: NodeJS.ErrnoException) =>
        resolve(error.code === 'EADDRINUSE'),
      )
      .listen(port, host, () => probe.close(() => resolve(false)))
  })

/** Whether a server holds `port` at either address `localhost` names; the bind catches a port bound but not yet listening, such as a server mid-start. */
const taken = async (port: number) => {
  for (const host of ['127.0.0.1', '::1'])
    if ((await answers(port, host)) || (await cannotBind(port, host)))
      return true
  return false
}

// Unset, HARNESS_PORT becomes the first run of three consecutive free ports, scanning in steps of 3 from a start this checkout's path hashes to, so worktrees started at once start apart; workers inherit it.
if (process.env.HARNESS_PORT === undefined) {
  const hash = createHash('sha256')
    .update(import.meta.dirname)
    .digest()
  let port = 10_000 + 3 * (hash.readUInt32BE() % 6_000)
  while (
    (await Promise.all([0, 1, 2].map((n) => taken(port + n)))).some(Boolean)
  )
    port += 3
  process.env.HARNESS_PORT = String(port)
}
const port = Number(process.env.HARNESS_PORT)

const ci = Boolean(process.env.CI)

// Firefox and WebKit skip the sampler's sweep and the tests tagged @chromium-only.
const chromiumOnly = {
  testIgnore: 'sampler.spec.ts',
  grepInvert: /@chromium-only/,
}

export default defineConfig({
  // Tests, not files, are what workers and shards take.
  fullyParallel: true,
  retries: ci ? 1 : 0,
  // One worker per vCPU of the CI runner: a test spends most of its time waiting on the browser.
  workers: ci ? 4 : undefined,
  reporter: ci ? [['dot'], ['blob']] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: ci ? 'retain-on-failure' : 'off',
    // A worker's tests share one context, reset between them: a fresh one costs 100 to 200ms a test in Firefox and WebKit. Nothing here grants permissions or sets geolocation, offline or extra headers, which the reset leaves.
    reuseContext: true,
  },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'], ...chromiumOnly },
    // Four WebKit workers saturate the 4-vCPU runner and stall its frames; the global limit above still holds the others at four.
    {
      name: 'webkit',
      use: devices['Desktop Safari'],
      workers: ci ? 2 : undefined,
      ...chromiumOnly,
    },
  ],
  webServer: [
    {
      // The next port serves the layout components composed in an Astro site, as the README shows.
      command: `node ../scripts/pdf-corpus.mjs && astro build --root site && node serve.mjs ${port}`,
      port,
    },
    {
      // The port after that serves the built sampler, never its dev server; `--ignore-lock` keeps `astro preview` in the foreground, which backgrounds itself when it detects an agent.
      command: `pnpm -s --dir .. sampler:assets && astro build --root ../sampler && astro preview --ignore-lock --root ../sampler --port ${port + 2}`,
      timeout: 180_000,
      port: port + 2,
    },
  ],
})
