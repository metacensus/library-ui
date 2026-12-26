import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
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

test('an inline import map the policy does not hash fails the build', async () => {
  await assert.rejects(
    buildFixture('importmap'),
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

const SELF = "default-src 'self'; connect-src 'self'; form-action 'self'"

/** Runs the policy's hook over one built page whose CSP is `csp` and whose body is `body`. */
async function check(csp, body, options) {
  const dir = mkdtempSync(join(tmpdir(), 'mc-site-policy-'))
  try {
    if (body !== undefined) {
      writeFileSync(
        join(dir, 'index.html'),
        `<!doctype html><html lang="en"><head><meta http-equiv="content-security-policy" content="${csp}"><title>t</title></head><body><main>${body}</main></body></html>`,
      )
    }
    await sitePolicy(options).hooks['astro:build:done']({
      dir: pathToFileURL(`${dir}/`),
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('a build with no page fails', async () => {
  await assert.rejects(check(SELF, undefined), /found no built page/)
})

test('a directive other than self fails', async () => {
  await assert.rejects(
    check("default-src 'self'; connect-src *; form-action 'self'", '<p>x</p>'),
    /connect-src is \*, not 'self'/,
  )
})

test('a style attribute fails while styleAttributes is false', async () => {
  await assert.rejects(
    check(
      `${SELF}; style-src-attr 'unsafe-inline'`,
      '<p style="color: red">x</p>',
    ),
    /p\[style\] is a style attribute/,
  )
})

test('a style attribute passes under styleAttributes and style-src-attr', async () => {
  await check(
    `${SELF}; style-src-attr 'unsafe-inline'`,
    '<p style="color: red">x</p>',
    { styleAttributes: true },
  )
})

test('a style attribute fails under styleAttributes without style-src-attr', async () => {
  await assert.rejects(
    check(SELF, '<p style="color: red">x</p>', { styleAttributes: true }),
    /p\[style\] is not allowed by style-src-attr/,
  )
})
