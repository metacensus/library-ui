import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectFloats } from './rules/floats'
import { expectFadeOnly, hold, release, stops } from './rules/motion'
import { expectGrows } from './rules/preview'

const floats = [
  { name: 'Display', surface: '.mc-display', first: 'radio', side: 'left' },
  {
    name: 'Cite this page',
    surface: '.mc-cite',
    first: 'button',
    side: 'right',
  },
] as const

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Float'),
        h(ui.DisplayControls),
        h(ui.CiteThisPage, {
          citation: {
            title: 'A page',
            authors: ['Doe, Jane'],
            date: '2026-11-10',
            publisher: 'MetaCensus',
            url: 'https://metacensus.org/c/abc',
          },
          risHref: '/a.ris',
          bibHref: '/a.bib',
        }),
        h('a', { href: '#' }, 'Elsewhere'),
      ),
    )
  })
})

test('opening swaps its button’s icon to a close by a blur, a fade alone under each stop', async ({
  page,
}) => {
  const button = page.getByRole('button', { name: 'Display' })
  const icon = button.locator('.mc-swap')
  const panel = page.locator('.mc-popover')
  const open = async () => {
    await hold(page)
    await button.click()
    await expect(panel).toBeVisible()
  }
  const shut = async () => {
    await release(page)
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
  }
  await open()
  const blurred = await icon.evaluate((el) =>
    el.getAnimations({ subtree: true }).some((animation) => {
      animation.currentTime = 0
      const target = (animation.effect as KeyframeEffect).target!
      return getComputedStyle(target).filter.startsWith('blur')
    }),
  )
  expect(blurred).toBe(true)
  await shut()
  await stops(page, async () => {
    await open()
    await expectFadeOnly(icon)
    await shut()
  })
})

// An open Popover holds the page behind it inert, and `landmark-one-main`,
// `page-has-heading-one` and `region` find no landmark or heading in what is
// left; the closed pages check them.
const openSkip = ['landmark-one-main', 'page-has-heading-one', 'region']

const geometry = (page: Page, surface: string) =>
  page.locator(`${surface} .mc-button`).evaluate((el) => {
    const box = el.getBoundingClientRect()
    return {
      radius: getComputedStyle(el).borderTopLeftRadius,
      left: box.left,
      right: window.innerWidth - box.right,
      bottom: window.innerHeight - box.bottom,
      width: box.width,
      height: box.height,
    }
  })

/** Waits for the fade, which axe would read as low contrast. */
const settle = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().length === 0)

for (const { name, surface, first, side } of floats)
  test.describe(name, () => {
    const button = (page: Page) => page.getByRole('button', { name })
    const panel = (page: Page) => page.getByRole('dialog', { name })
    const popover = (page: Page) => page.locator('.mc-popover')

    test('hover and focus leave it closed; pressing opens it', async ({
      page,
    }) => {
      await button(page).hover()
      await button(page).focus()
      await expect(button(page)).toHaveAttribute('aria-expanded', 'false')
      await expect(panel(page)).toBeHidden()
      await button(page).click()
      await expect(button(page)).toHaveAttribute('aria-expanded', 'true')
      await expect(panel(page)).toBeVisible()
      await expect(
        panel(page)
          .getByRole(first, first === 'radio' ? { checked: true } : {})
          .first(),
      ).toBeVisible()
    })

    test('the button keeps its round corner, and button and panel float', async ({
      page,
    }) => {
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        // A hovered button draws the hover fill.
        await page.mouse.move(0, 0)
        const closed = await geometry(page, surface)
        expect([closed.width, closed.height]).toEqual([44, 44])
        expect(closed.radius).toBe('22px')
        await expectFloats(page.locator(`${surface} .mc-button`), scheme)
        await button(page).click()
        await expect(panel(page)).toBeVisible()
        await settle(page)
        const open = await geometry(page, surface)
        expect(open).toEqual(closed)
        const box = (await popover(page).boundingBox())!
        const edge = (await button(page).boundingBox())!
        expect(box.y + box.height).toBeLessThanOrEqual(edge.y)
        expect(box.width).toBeGreaterThanOrEqual(320)
        expect(side === 'left' ? box.x : box.x + box.width).toBeCloseTo(
          side === 'left' ? edge.x : edge.x + edge.width,
          0,
        )
        await expectFloats(popover(page), scheme)
        await page.keyboard.press('Escape')
        await expect(panel(page)).toBeHidden()
      }
    })

    test('Escape and a press outside close it and return focus to the button', async ({
      page,
    }) => {
      await button(page).click()
      await expect(panel(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel(page)).toBeHidden()
      await expect(button(page)).toBeFocused()

      await button(page).click()
      await expect(panel(page)).toBeVisible()
      await page.mouse.click(page.viewportSize()!.width / 2, 100)
      await expect(panel(page)).toBeHidden()
      await expect(button(page)).toBeFocused()
    })

    test('focus moves into the panel on open', async ({ page }) => {
      await button(page).click()
      await expect(panel(page)).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(
        panel(page)
          .getByRole(first, first === 'radio' ? { checked: true } : {})
          .first(),
      ).toBeFocused()
    })

    for (const mode of ['full', 'reduced', 'still'] as const)
      test(`the panel grows in, and only fades under reduced motion or still (${mode})`, async ({
        page,
      }) => {
        if (mode === 'reduced')
          await page.emulateMedia({ reducedMotion: 'reduce' })
        if (mode === 'still')
          await page.evaluate(() =>
            document.documentElement.classList.add('still'),
          )
        await button(page).click()
        await expect(panel(page)).toBeVisible()
        await expectGrows(popover(page), mode === 'full')
      })

    test(
      'the open panel has no accessibility violations on both grounds',
      { tag: '@chromium-only' },
      async ({ page }) => {
        await button(page).click()
        await expect(page.getByRole('dialog')).toBeVisible()
        for (const scheme of ['light', 'dark'] as const) {
          await page.emulateMedia({ colorScheme: scheme })
          await page.evaluate(() => {
            document.body.style.background = 'var(--mc-ground)'
            document.body.style.color = 'var(--mc-ink)'
          })
          await settle(page)
          expect(
            (await new AxeBuilder({ page }).disableRules(openSkip).analyze())
              .violations,
          ).toEqual([])
        }
      },
    )
  })
