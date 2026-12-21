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
      sealed: { seal: { institutionalSignature: key } },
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
      if (r.institutionalSignature || r.seal) protections.push('org-signature')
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
    'Protected: signed by an organization',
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
  expect(calls).toHaveLength(6)
  expect(calls.every(([, readAs]) => readAs === 'x.Record')).toBe(true)
  expect(calls.map(([fields]) => fields)).not.toContain('content')
})

test('axe finds nothing in light or dark', async ({ page }) => {
  await page.goto('/')
  await mount(page, all)
  await expect(mark(page, 'sealed')).toHaveCount(1)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
})
