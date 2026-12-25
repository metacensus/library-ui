import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type {
  Protection,
  SignedRecordShape,
  VerifyRecord,
} from '@metacensus/library-ui'

/** The verifier's calls, in order, and the answers a spec gives it. */
const mount = (page: Page, ids: string[]) =>
  page.evaluate((ids) => {
    const { ui, h, mount } = window.harness
    const key = { keyId: 'k' }
    const records: Record<string, SignedRecordShape> = {
      unsigned: { content: {} },
      signed: { userSignature: key },
      countersigned: { userSignature: key, institutionalSignature: key },
      removed: { userSignature: key, removal: {} },
      sealed: {
        seal: { institutionalSignature: key, content: { entries: [{}, {}] } },
      },
      uploaded: {
        seal: { institutionalSignature: key, content: { entries: [{}] } },
      },
      fails: { userSignature: { keyId: 'bad' } },
      throws: { userSignature: { keyId: 'throws' } },
      waits: { userSignature: { keyId: 'slow' } },
    }
    window.calls = []
    const verify: VerifyRecord = (record, readAs) => {
      window.calls.push([Object.keys(record).join(), readAs])
      const r = record
      if (r.userSignature?.keyId === 'bad') return Promise.resolve([])
      if (r.userSignature?.keyId === 'throws')
        return Promise.reject(new Error('no key'))
      if (r.userSignature?.keyId === 'slow') return new Promise(() => {})
      const protections: Protection[] = []
      if (r.userSignature) protections.push('user-signature')
      if (r.institutionalSignature) protections.push('org-signature')
      if (r.seal) protections.push('org-seal')
      return Promise.resolve(protections)
    }
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    const row = (id: string) =>
      h(
        'li',
        { key: id, id },
        h(ui.SignedRecordMark, { record: records[id]!, readAs: 'x.Record' }),
        `Record ${id}`,
      )
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Records'),
        h(ui.ProtectionVerifierProvider, {
          verify,
          children: h('ul', null, ...ids.map(row)),
        }),
        h(
          'ul',
          { id: 'bare' },
          h(ui.SignedRecordMark, {
            record: records.signed!,
            readAs: 'x.Record',
          }),
        ),
      ),
    )
  }, ids)

const mark = (page: Page, id: string) =>
  page.locator(`#${id} .mc-protection-mark`)

const all = [
  'unsigned',
  'signed',
  'countersigned',
  'removed',
  'sealed',
  'uploaded',
  'fails',
  'throws',
  'waits',
]

test('a record draws what the verifier returns, in each form', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page, all)
  await expect(mark(page, 'signed')).toHaveAttribute(
    'aria-label',
    'Protected: signed by its author',
  )
  await expect(mark(page, 'countersigned')).toHaveAttribute(
    'aria-label',
    'Protected: signed by its author, signed by an organization',
  )
  await expect(mark(page, 'sealed')).toHaveAttribute(
    'aria-label',
    'Protected: sealed by the organization when the run finished',
  )
  await expect(mark(page, 'uploaded')).toHaveAttribute(
    'aria-label',
    'Protected: sealed by the organization when uploaded',
  )
})

test('nothing draws for an unsigned or removed record, a check that fails, throws or never answers, or no provider', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page, all)
  await expect(mark(page, 'sealed')).toHaveCount(1)
  for (const id of ['unsigned', 'removed', 'fails', 'throws', 'waits'])
    await expect(mark(page, id), id).toHaveCount(0)
  await expect(page.locator('#bare .mc-protection-mark')).toHaveCount(0)
})

test('only a record that claims a signature is checked, as the type its signer signed', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page, all)
  await expect(mark(page, 'sealed')).toHaveCount(1)
  const calls = await page.evaluate(() => window.calls)
  expect(calls).toHaveLength(7)
  expect(calls.every(([, readAs]) => readAs === 'x.Record')).toBe(true)
  expect(calls.map(([fields]) => fields)).not.toContain('content')
})

test(
  'axe finds nothing in light or dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await page.goto('/')
    await mount(page, all)
    await expect(mark(page, 'sealed')).toHaveCount(1)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
  },
)

/** A verifier whose answers the spec gives, one at a time, and a root the spec
 *  renders a record into again. */
const deferred = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const w = window as unknown as {
      pending: ((protections: Protection[]) => void)[]
      show: (name: string, readAs?: string) => Promise<void>
      errors: string[]
    }
    w.pending = []
    w.errors = []
    window.addEventListener('error', (e) => w.errors.push(e.message))
    const origin = console.error
    console.error = (...args) => {
      w.errors.push(args.join(' '))
      origin(...args)
    }
    const records: Record<string, SignedRecordShape> = {
      a: { userSignature: { keyId: 'a' } },
      b: { userSignature: { keyId: 'b' } },
    }
    const verify: VerifyRecord = () =>
      new Promise((resolve) => w.pending.push(resolve))
    w.show = (name, readAs = 'x.Record') =>
      mount(
        h(ui.ProtectionVerifierProvider, {
          verify,
          children: h('div', { id: 'host' }, [
            h(ui.SignedRecordMark, {
              key: 'm',
              record: records[name]!,
              readAs,
            }),
          ]),
        }),
      )
  })

const answer = (page: Page, index: number) =>
  page.evaluate(
    (index) =>
      (window as unknown as { pending: ((p: string[]) => void)[] }).pending[
        index
      ]!(['user-signature']),
    index,
  )

const show = (page: Page, name: string, readAs?: string) =>
  page.evaluate(
    ([name, readAs]) =>
      (
        window as unknown as { show: (n: string, r?: string) => Promise<void> }
      ).show(name!, readAs),
    [name, readAs],
  )

const drawn = (page: Page) => page.locator('#host .mc-protection-mark')

test('an answer for the record shown before draws nothing for the one shown now', async ({
  page,
}) => {
  await page.goto('/')
  await deferred(page)
  await show(page, 'a')
  await show(page, 'b')
  await answer(page, 0)
  await page.waitForTimeout(100)
  await expect(drawn(page)).toHaveCount(0)
  await answer(page, 1)
  await expect(drawn(page)).toHaveCount(1)
})

test('a drawn answer is not kept for the next record or the next readAs', async ({
  page,
}) => {
  await page.goto('/')
  await deferred(page)
  await show(page, 'a')
  await answer(page, 0)
  await expect(drawn(page)).toHaveCount(1)
  await show(page, 'b')
  await expect(drawn(page)).toHaveCount(0)
  await answer(page, 1)
  await expect(drawn(page)).toHaveCount(1)
  await show(page, 'b', 'x.Other')
  await expect(drawn(page)).toHaveCount(0)
})

test('an answer for the readAs shown before draws nothing for the one shown now', async ({
  page,
}) => {
  await page.goto('/')
  await deferred(page)
  await show(page, 'a', 'x.First')
  await show(page, 'a', 'x.Second')
  await answer(page, 0)
  await page.waitForTimeout(100)
  await expect(drawn(page)).toHaveCount(0)
  await answer(page, 1)
  await expect(drawn(page)).toHaveCount(1)
})

test('a late answer for the record shown before leaves the one shown now drawn', async ({
  page,
}) => {
  await page.goto('/')
  await deferred(page)
  await show(page, 'a')
  await show(page, 'b')
  await answer(page, 1)
  await expect(drawn(page)).toHaveCount(1)
  await answer(page, 0)
  await page.waitForTimeout(100)
  await expect(drawn(page)).toHaveCount(1)
})

test('a late answer for the readAs shown before leaves the one shown now drawn', async ({
  page,
}) => {
  await page.goto('/')
  await deferred(page)
  await show(page, 'a', 'x.First')
  await show(page, 'a', 'x.Second')
  await answer(page, 1)
  await expect(drawn(page)).toHaveCount(1)
  await answer(page, 0)
  await page.waitForTimeout(100)
  await expect(drawn(page)).toHaveCount(1)
})

test('an answer after the mark is gone raises no error (a regression check: React 19 would not warn either way)', async ({
  page,
}) => {
  await page.goto('/')
  await deferred(page)
  await show(page, 'a')
  await page.evaluate(() => window.harness.mount(null))
  await answer(page, 0)
  await page.waitForTimeout(100)
  expect(
    await page.evaluate(
      () => (window as unknown as { errors: string[] }).errors,
    ),
  ).toEqual([])
})

test('a verifier that throws draws nothing and raises nothing', async ({
  page,
}) => {
  await page.goto('/')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const verify: VerifyRecord = () => {
      throw new Error('no key')
    }
    return mount(
      h(ui.ProtectionVerifierProvider, {
        verify,
        children: h('div', { id: 'host' }, [
          h(ui.SignedRecordMark, {
            key: 'm',
            record: { userSignature: { keyId: 'k' } },
            readAs: 'x.Record',
          }),
        ]),
      }),
    )
  })
  await expect(page.locator('#host')).toBeAttached()
  await expect(drawn(page)).toHaveCount(0)
  expect(errors).toEqual([])
})
