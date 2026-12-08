import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectFloats } from './rules/floats'

// Display and Cite are one `Float`: the same assertions run for both.
const floats = [
  { name: 'Display', surface: '.mc-display', first: 'radio', side: 'left' },
  { name: 'Cite this page', surface: '.mc-cite', first: 'link', side: 'right' },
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

const geometry = (page: Page, surface: string) =>
  page.locator(surface).evaluate((el) => {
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

for (const { name, surface, first, side } of floats)
  test.describe(name, () => {
    const button = (page: Page) => page.getByRole('button', { name })
    const panel = (page: Page) => page.locator(`${surface} .mc-float-panel`)
    const settle = (page: Page) =>
      page.evaluate(() =>
        Promise.all(document.getAnimations().map((a) => a.finished)),
      )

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
      await expect(button(page)).toHaveAttribute(
        'aria-controls',
        (await panel(page).getAttribute('id'))!,
      )
    })

    test('the surface keeps the button radius and corner, and floats', async ({
      page,
    }) => {
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        const closed = await geometry(page, surface)
        expect([closed.width, closed.height]).toEqual([44, 44])
        expect(closed.radius).toBe('22px')
        await expectFloats(page.locator(surface), scheme)
        await button(page).click()
        await expect(panel(page)).toBeVisible()
        await settle(page)
        const open = await geometry(page, surface)
        expect(open.width).toBeGreaterThan(44)
        expect(open.radius).toBe('22px')
        expect(open.bottom).toBeCloseTo(closed.bottom, 0)
        expect(open[side]).toBeCloseTo(closed[side], 0)
        expect(open.height).toBeGreaterThan(44)
        await expectFloats(page.locator(surface), scheme)
        await button(page).click()
        await expect(panel(page)).toBeHidden()
      }
    })

    test('Escape, pressing again and a click outside each close it', async ({
      page,
    }) => {
      await button(page).click()
      await expect(panel(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel(page)).toBeHidden()
      await settle(page)
      await expect(button(page)).toBeFocused()

      await button(page).click()
      await expect(panel(page)).toBeVisible()
      await button(page).click()
      await expect(panel(page)).toBeHidden()
      await settle(page)
      await expect(button(page)).toBeFocused()

      await button(page).click()
      await expect(panel(page)).toBeVisible()
      await page.mouse.click(page.viewportSize()!.width / 2, 100)
      await expect(panel(page)).toBeHidden()
      await settle(page)
    })

    test('a click on a control outside leaves focus where it landed', async ({
      page,
      browserName,
    }) => {
      await button(page).click()
      await expect(panel(page)).toBeVisible()
      const elsewhere = page.getByRole('link', { name: 'Elsewhere' })
      await elsewhere.click()
      await expect(panel(page)).toBeHidden()
      await settle(page)
      await expect(button(page)).not.toBeFocused()
      // Safari does not focus a link it is clicked on.
      if (browserName !== 'webkit') await expect(elsewhere).toBeFocused()
    })

    test('focus moves into the panel on open', async ({ page }) => {
      await button(page).click()
      await expect(
        panel(page)
          .getByRole(first, first === 'radio' ? { checked: true } : {})
          .first(),
      ).toBeFocused()
    })

    test('pressing the other float closes this one', async ({ page }) => {
      const other = floats.find((f) => f.name !== name)!
      await button(page).click()
      await expect(panel(page)).toBeVisible()
      await page.getByRole('button', { name: other.name }).click()
      await expect(panel(page)).toBeHidden()
      await expect(
        page.locator(`${other.surface} .mc-float-panel`),
      ).toBeVisible()
    })

    test('it moves, unless motion is stopped by the OS or by `still`', async ({
      page,
    }) => {
      const timing = () =>
        page.evaluate(
          (selectors: string[]) =>
            selectors.map((s) => {
              const style = getComputedStyle(document.querySelector(s)!)
              return [style.transitionDuration, style.transitionDelay]
            }),
          [surface, `${surface} .mc-float-panel`],
        )
      const [moving, hiding] = (await timing()) as [string[], string[]]
      expect(moving[0]).not.toBe('0s')
      expect(hiding[1]).not.toBe('0s')
      await page.emulateMedia({ reducedMotion: 'reduce' })
      expect(await timing()).toEqual([
        ['0s', '0s'],
        ['0s', '0s'],
      ])
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.evaluate(() => document.documentElement.classList.add('still'))
      expect(await timing()).toEqual([
        ['0s', '0s'],
        ['0s', '0s'],
      ])
    })

    test('the open panel has no accessibility violations on both grounds', async ({
      page,
    }) => {
      await button(page).click()
      await expect(panel(page)).toBeVisible()
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        await page.evaluate(() => {
          document.body.style.background = 'var(--mc-ground)'
          document.body.style.color = 'var(--mc-ink)'
        })
        await settle(page)
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        )
      }
    })
  })
