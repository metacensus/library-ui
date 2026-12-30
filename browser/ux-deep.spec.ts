import { expect, test } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Task } from '../sampler/src/ux-deep/changes'
import { sampler } from './origins'

test.use({ baseURL: sampler })

const sources = join(import.meta.dirname, '../sampler/src')
const dir = join(sources, 'ux-deep/changes')

/** Every change, as the Tasks' files write them. */
const changes = (
  await Promise.all(
    readdirSync(dir).map(
      async (file) =>
        ((await import(join(dir, file))) as { task: Task }).task.changes,
    ),
  )
).flat()

test('the sheet lists one entry per change across the Tasks’ files', async ({
  page,
}) => {
  await page.goto('/ux-deep/')
  const ids = await page
    .locator('.ux-cards > li')
    .evaluateAll((items) => items.map((item) => item.id))
  expect(ids.sort()).toEqual(changes.map(({ id }) => id).sort())
})

/** The `where` links whose example id the page computes, which
 *  `test/ux-deep.test.mjs` cannot read from its source. */
const computed = [
  ...new Set(
    changes
      .flatMap(({ where }) => where)
      .filter((path) => {
        const hash = /#(.+)$/.exec(path)?.[1]
        if (!hash || path.startsWith('/app/')) return false
        const route = path.replace(/[?#].*$/, '').replace(/^\/|\/$/g, '')
        const source = readFileSync(
          join(sources, 'pages', `${route || 'index'}.astro`),
          'utf8',
        )
        return !source.includes(`id="${hash}"`)
      }),
  ),
]

test('each `where` link whose id its page computes reaches an element', async ({
  page,
}) => {
  expect(computed.length).toBeGreaterThan(0)
  for (const path of computed) {
    await page.goto(path)
    await expect(
      page.locator(`[id="${/#(.+)$/.exec(path)![1]}"]`),
      path,
    ).toBeAttached()
  }
})
