import { expect, test, type Locator, type Page } from '@playwright/test'

/** Mounts each control that gives under a press, and a disabled Button. */
const mount = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const options = [
      { value: 'day', label: 'Day' },
      { value: 'week', label: 'Week' },
    ]
    return mount(
      h(
        'main',
        null,
        h(ui.Button, null, 'Save'),
        h(ui.Button, { disabled: true }, 'Off'),
        h(ui.IconButton, { icon: h(ui.PlusIcon), label: 'Add' }),
        h(ui.Choice, { look: 'pills', label: 'Only show', options }),
        h(ui.Choice, {
          look: 'segments',
          label: 'Span',
          name: 'span',
          options,
        }),
        h(ui.CreateButton, { label: 'New topic', onPress: () => {} }),
        h(ui.Menu, {
          trigger: 'Actions',
          items: [{ id: 'copy', label: 'Copy' }],
        }),
      ),
    )
  })

const scale = (control: Locator) =>
  control.evaluate((el) => getComputedStyle(el).scale)

/** Resolves once every transition running on `control` has finished, so a
 *  scale read after it is where the transition settled, not a frame on its
 *  way there. */
const transitioned = (control: Locator) =>
  control.evaluate((el) =>
    Promise.all(el.getAnimations().map(({ finished }) => finished)).then(
      () => {},
    ),
  )

/** Presses `control` and resolves with its scale once its transition has
 *  settled, the button still held. */
const held = async (page: Page, control: Locator, expected: string) => {
  const box = (await control.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await transitioned(control)
  await expect
    .poll(() => scale(control), { timeout: 2000 })
    .toBe(expected)
    // eslint-disable-next-line no-restricted-syntax -- a scale that stays put times the poll out, which the next check reads
    .catch(() => {})
  // A scale that should stay put gets the transition's time to move.
  if (expected !== '0.97') await page.waitForTimeout(200)
  const got = await scale(control)
  await page.mouse.up()
  return got
}

const pressable = (page: Page) => [
  page.getByRole('button', { name: 'Save' }),
  page.getByRole('button', { name: 'Add' }),
  page.locator('.mc-pill').first(),
  page.locator('.mc-segment').first(),
  page.getByRole('button', { name: 'New topic' }),
]

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await mount(page)
})

test('a press gives each control to 0.97 over the press duration, and lets go on release', async ({
  page,
}) => {
  for (const control of pressable(page)) {
    expect(
      await control.evaluate((el) => {
        const s = getComputedStyle(el)
        return [s.transitionProperty, s.transitionDuration]
      }),
    ).toEqual(['scale', '0.12s'])
    expect(await held(page, control, '0.97')).toBe('0.97')
    await expect.poll(() => scale(control)).toBe('none')
  }
})

test('a disabled Button, and a trigger whose panel is placed from its box, do not give', async ({
  page,
}) => {
  const off = page.getByRole('button', { name: 'Off' })
  expect(await held(page, off, 'none')).toBe('none')
  const trigger = page.getByRole('button', { name: 'Actions' })
  expect(await held(page, trigger, 'none')).toBe('none')
})

test('under reduced motion, by the OS or by `still`, a press leaves the scale as it is', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const control of pressable(page))
    expect(await held(page, control, '1')).toBe('1')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => document.documentElement.classList.add('still'))
  for (const control of pressable(page))
    expect(await held(page, control, '1')).toBe('1')
})
