import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectChoiceOnFirstLine, expectDrawnChoice } from './rules/choice'

/** Mounts a group mixing described and undescribed options, a plain group
 *  beside it. */
const mount = async (page: Page) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    mount(
      h(
        'main',
        null,
        h('h1', null, 'Radios'),
        h(ui.RadioGroup, {
          legend: 'Described',
          name: 'described',
          options: [
            { value: 'a', label: 'Option A', description: 'What A means.' },
            { value: 'b', label: 'Option B', description: 'What B means.' },
            { value: 'c', label: 'Option C' },
          ],
        }),
        h(ui.RadioGroup, {
          legend: 'Plain',
          name: 'plain',
          options: [
            { value: 'a', label: 'Option A' },
            { value: 'b', label: 'Option B' },
          ],
        }),
      ),
    )
  })
}

const described = (page: Page) => page.getByRole('group', { name: 'Described' })
const plain = (page: Page) => page.getByRole('group', { name: 'Plain' })
const ring = (page: Page) =>
  page.evaluate(() => {
    const s = getComputedStyle(document.activeElement!)
    return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.outlineOffset]
  })

test('a radio is named by its label alone and described by its description', async ({
  page,
}) => {
  await mount(page)
  const group = described(page)
  for (const name of ['A', 'B']) {
    const radio = group.getByRole('radio', { name: `Option ${name}` })
    await expect(radio).toHaveAccessibleName(`Option ${name}`)
    await expect(radio).toHaveAccessibleDescription(`What ${name} means.`)
  }
  const bare = group.getByRole('radio', { name: 'Option C' })
  await expect(bare).toHaveAccessibleName('Option C')
  await expect(bare).toHaveAccessibleDescription('')
})

test('arrows move the check across described and undescribed options, and Tab leaves the group', async ({
  page,
  browserName,
}) => {
  await mount(page)
  const group = described(page)
  await group.getByRole('radio', { name: 'Option A' }).focus()
  for (const name of ['Option B', 'Option C']) {
    await page.keyboard.press('ArrowDown')
    await expect(group.getByRole('radio', { name })).toBeFocused()
    await expect(group.getByRole('radio', { name })).toBeChecked()
  }
  await page.keyboard.press('ArrowUp')
  await expect(group.getByRole('radio', { name: 'Option B' })).toBeChecked()
  // WebKit tabs to controls only with Alt.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(
    plain(page).getByRole('radio', { name: 'Option A' }),
  ).toBeFocused()
})

test("a described radio's focus ring is a plain radio's", async ({ page }) => {
  await mount(page)
  await plain(page).getByRole('radio', { name: 'Option A' }).focus()
  const expected = await ring(page)
  await described(page).getByRole('radio', { name: 'Option A' }).focus()
  expect(await ring(page)).toEqual(expected)
  await page.keyboard.press('ArrowDown')
  expect(await ring(page)).toEqual(expected)
})

test('with the head script run, a clicked radio shows no ring, and an arrow key brings it back', async ({
  page,
}) => {
  await mount(page)
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  const group = plain(page)
  const clicked = group.getByRole('radio', { name: 'Option A' })
  await group.getByText('Option A').click()
  await expect(clicked).toBeChecked()
  // Whether the click focused it is the engine's: Safari's does not.
  expect(
    await clicked.evaluate((el) => getComputedStyle(el).outlineStyle),
  ).toBe('none')
  await clicked.focus()
  await page.keyboard.press('ArrowDown')
  await expect(group.getByRole('radio', { name: 'Option B' })).toBeFocused()
  expect((await ring(page)).slice(0, 2)).toEqual(['solid', '2px'])
})

test("the radio sits on its label's line, and a click on the description checks it", async ({
  page,
}) => {
  await mount(page)
  const group = described(page)
  const radio = (await group
    .getByRole('radio', { name: 'Option B' })
    .boundingBox())!
  const label = (await group
    .getByText('Option B', { exact: true })
    .boundingBox())!
  const centre = radio.y + radio.height / 2
  expect(centre).toBeGreaterThanOrEqual(label.y)
  expect(centre).toBeLessThanOrEqual(label.y + label.height)

  await group.getByText('What B means.').click()
  await expect(group.getByRole('radio', { name: 'Option B' })).toBeChecked()
})

test('a described radio is drawn, and sits on the first line of its label', async ({
  page,
}) => {
  await mount(page)
  const group = described(page)
  for (const name of ['A', 'B', 'C'])
    await expectChoiceOnFirstLine(
      group.getByRole('radio', { name: `Option ${name}` }),
    )
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await expectDrawnChoice(
      group.getByRole('radio', { name: 'Option A' }),
      'unchecked',
      scheme,
    )
    await group.getByRole('radio', { name: 'Option B' }).check()
    await expectDrawnChoice(
      group.getByRole('radio', { name: 'Option B' }),
      'checked',
      scheme,
    )
  }
})

// At twice the pixel density, a round radio's 1.5px border is a solid row at
// its top rather than a blend with the ground.
test.describe('at twice the density', () => {
  test.use({ deviceScaleFactor: 2 })
  for (const scheme of ['light', 'dark'] as const) {
    test(`a group inside a Field with an error draws its radios invalid in ${scheme}`, async ({
      page,
    }) => {
      // The scheme first, so no border transition is under way when it is read.
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto('/')
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        mount(
          h(
            'main',
            null,
            h('h1', null, 'Radios'),
            h(ui.Field, {
              error: 'Choose one.',
              children: h(ui.RadioGroup, {
                legend: 'Invalid',
                name: 'invalid',
                options: [
                  { value: 'a', label: 'Option A' },
                  { value: 'b', label: 'Option B' },
                ],
              }),
            }),
          ),
        )
      })
      const radio = page.getByRole('radio', { name: 'Option A' })
      await expect(radio).toHaveAttribute('aria-invalid', 'true')
      await expectDrawnChoice(radio, 'invalid', scheme)
    })
  }
})

test('both groups pass axe on both grounds', async ({ page }) => {
  await mount(page)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
    })
    expect(
      (await new AxeBuilder({ page }).analyze()).violations,
      scheme,
    ).toEqual([])
  }
})
