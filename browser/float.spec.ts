import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectFloats } from './rules/floats'
import { expectFadeOnly, hold, release, stops } from './rules/motion'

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

test('opening swaps its button’s icon to a close by a blur, a fade alone under each stop', async ({
  page,
}) => {
  const button = page.getByRole('button', { name: 'Display' })
  const icon = button.locator('.mc-swap')
  const panel = page.locator('.mc-display .mc-float-panel')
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

    test('the button keeps its size and corner, and the open panel floats from it as one surface', async ({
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
        expect(await geometry(page, surface)).toEqual(closed)
        const open = await geometry(page, `${surface} .mc-float-panel`)
        expect(open.width).toBeGreaterThan(44)
        expect(open[side]).toBeCloseTo(closed[side], 0)
        expect(open.bottom).toBeCloseTo(closed.bottom + closed.height, 0)
        // The panel's surface reaches down behind the button, in the
        // button's own fill, edge, shadow and radius.
        const surfaceOf = await panel(page).evaluate((el) => {
          const box = el.getBoundingClientRect()
          const root = el.parentElement!.getBoundingClientRect()
          const look = (cs: CSSStyleDeclaration) => [
            cs.backgroundColor,
            cs.borderTopColor,
            cs.boxShadow,
            cs.borderTopLeftRadius,
          ]
          return {
            look: look(getComputedStyle(el, '::before')),
            want: look(getComputedStyle(el.parentElement!)),
            height: parseFloat(getComputedStyle(el, '::before').height),
            reach: root.bottom - box.top,
          }
        })
        expect(surfaceOf.look).toEqual(surfaceOf.want)
        expect(surfaceOf.height).toBeCloseTo(surfaceOf.reach, 0)
        await button(page).click()
        await expect(panel(page)).toBeHidden()
        await settle(page)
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

    test('it grows from the button by a clip and a fade on the ease-out curve, and only fades once motion is stopped by the OS or by `still`', async ({
      page,
    }) => {
      const curve = 'cubic-bezier(0.23, 1, 0.32, 1)'
      const timing = () =>
        page.evaluate((selector) => {
          const panel = document.querySelector(`${selector} .mc-float-panel`)!
          const style = getComputedStyle(panel)
          return [
            getComputedStyle(document.querySelector(selector)!)
              .transitionDuration,
            style.transitionProperty,
            style.transitionDuration,
            style.transitionTimingFunction,
          ]
        }, surface)
      const moving = ['0s', 'clip-path, opacity, visibility']
      expect(await timing()).toEqual([
        ...moving,
        '0.15s, 0.15s, 0s',
        `${curve}, ${curve}, linear`,
      ])
      await button(page).click()
      await expect(panel(page)).toBeVisible()
      expect((await timing()).slice(0, 3)).toEqual([
        ...moving,
        '0.2s, 0.2s, 0s',
      ])
      await settle(page)
      const open = await panel(page).evaluate(
        (el) => getComputedStyle(el).clipPath,
      )
      await button(page).click()
      await expect(panel(page)).toBeHidden()

      // Stopped, the closed clip is already the open one: only the fade moves.
      await stops(page, async () => {
        await settle(page)
        expect(
          await panel(page).evaluate((el) => getComputedStyle(el).clipPath),
        ).toBe(open)
      })
    })

    for (const stop of ['still', 'reduce'] as const)
      test(`under ${stop}, the panel fades out whole: its clip stays open until it is hidden`, async ({
        page,
      }) => {
        if (stop === 'still')
          await page.evaluate(() =>
            document.documentElement.classList.add('still'),
          )
        else await page.emulateMedia({ reducedMotion: 'reduce' })
        await button(page).click()
        await expect(panel(page)).toBeVisible()
        await settle(page)
        const open = await panel(page).evaluate(
          (el) => getComputedStyle(el).clipPath,
        )
        // The fade out is held as it starts, so a slow page cannot finish it
        // before it is read.
        await panel(page).evaluate((el) =>
          el.addEventListener('transitionrun', () =>
            el.getAnimations().forEach((a) => a.pause()),
          ),
        )
        await button(page).click()
        await expect
          .poll(() => panel(page).evaluate((el) => el.getAnimations().length))
          .toBeGreaterThan(0)
        // Halfway through the fade out, held there.
        const mid = await panel(page).evaluate((el) => {
          for (const a of el.getAnimations()) {
            a.pause()
            a.currentTime = 75
          }
          const style = getComputedStyle(el)
          return {
            opacity: parseFloat(style.opacity),
            clip: style.clipPath,
            visibility: style.visibility,
          }
        })
        expect(mid.opacity).toBeGreaterThan(0)
        expect(mid.opacity).toBeLessThan(1)
        expect(mid.clip).toBe(open)
        expect(mid.visibility).toBe('visible')
        await panel(page).evaluate((el) =>
          el.getAnimations().forEach((a) => a.play()),
        )
        await expect(panel(page)).toBeHidden()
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
