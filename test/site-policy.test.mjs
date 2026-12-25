import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { build } from 'astro'
import sitePolicy from '@metacensus/library-ui-astro/site-policy'

const fixtures = join(import.meta.dirname, '../browser/site/policy')

/** Builds the fixture whose one page is `<fixture>/pages/index.astro`, under the policy a site sets. */
async function buildFixture(fixture) {
  const out = mkdtempSync(join(tmpdir(), 'mc-site-policy-'))
  try {
    await build({
      configFile: false,
      root: fixtures,
      srcDir: join(fixtures, fixture),
      outDir: join(out, 'dist'),
      cacheDir: join(out, 'cache'),
      logLevel: 'silent',
      security: {
        csp: {
          directives: [
            "default-src 'self'",
            "connect-src 'self'",
            "form-action 'self'",
          ],
        },
      },
      integrations: [sitePolicy()],
    })
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
}

test('a clean page builds', async () => {
  await buildFixture('clean')
})

test('an inline script the policy does not hash fails the build', async () => {
  await assert.rejects(
    buildFixture('unhashed-script'),
    /index\.html: an inline script is not hashed in script-src/,
  )
})

test('an inline handler fails the build', async () => {
  await assert.rejects(
    buildFixture('inline-handler'),
    /index\.html: button\[onclick\] is an inline handler/,
  )
})

test('a serious axe violation fails the build', async () => {
  await assert.rejects(
    buildFixture('axe-violation'),
    /index\.html: axe button-name at button/,
  )
})
