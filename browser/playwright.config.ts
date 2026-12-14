import { defineConfig, devices } from '@playwright/test'
import { createHash } from 'node:crypto'
import { connect, createServer } from 'node:net'

/** Whether a connection to `port` at `host` is accepted. */
const answers = (port: number, host: string) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(port, host)
      .once('connect', () => {
        socket.destroy()
        resolve(true)
      })
      .once('error', () => resolve(false))
  })

/** Whether `port` cannot be bound at `host`. */
const bound = (port: number, host: string) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
      .once('error', (error: NodeJS.ErrnoException) =>
        resolve(error.code === 'EADDRINUSE'),
      )
      .listen(port, host, () => probe.close(() => resolve(false)))
  })

/** Whether a server holds `port` at either address `localhost` names: a bind alone misses a wildcard listener where SO_REUSEADDR lets the bind through. */
const taken = async (port: number) => {
  for (const host of ['127.0.0.1', '::1'])
    // A connect first, so it never reaches the bind's own probe.
    if ((await answers(port, host)) || (await bound(port, host))) return true
  return false
}

// Unset, HARNESS_PORT becomes the first of three free ports, scanning up from one this checkout's path picks, so worktrees started at once start apart; workers inherit it.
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
      port,
    },
    {
      // The port after that serves the built sampler, never its dev server; `--ignore-lock` keeps `astro preview` in the foreground, which backgrounds itself when it detects an agent.
      command: `npm run -s sampler:assets --prefix .. && astro build --root ../sampler && astro preview --ignore-lock --root ../sampler --port ${port + 2}`,
      timeout: 180_000,
      port: port + 2,
    },
  ],
})
