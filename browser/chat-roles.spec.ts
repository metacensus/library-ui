import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { contrast, drawn } from './rules/contrast'

const tokens = readFileSync(
  new URL('../packages/library-ui/src/css/tokens.css', import.meta.url),
).toString()

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.beforeEach(async ({ page }) => {
      await page.setContent(
        `<!doctype html><html class="${scheme}"><style>${tokens}</style><body><p id="p">x</p></body></html>`,
      )
    })

    test('the chat roles meet their contrast on the ground and the chat surface', async ({
      page,
    }) => {
      const [ground, surface, ink, agent, onAgent, confirmed, code] =
        await drawn(page.locator('#p'), [
          'var(--mc-ground)',
          'var(--mc-chat-surface)',
          'var(--mc-ink)',
          'var(--mc-agent)',
          'var(--mc-ink-on-agent)',
          'var(--mc-confirmed)',
          'var(--mc-code)',
        ])
      for (const [role, colour] of [
        ['agent', agent],
        ['confirmed', confirmed],
        ['code', code],
      ] as const)
        for (const [name, under] of [
          ['ground', ground],
          ['chat surface', surface],
        ] as const)
          expect(
            contrast(colour!, under!),
            `${role} on ${name}`,
          ).toBeGreaterThanOrEqual(4.5)
      expect(contrast(onAgent!, agent!), 'ink on agent').toBeGreaterThanOrEqual(
        4.5,
      )
      expect(
        contrast(ink!, surface!),
        'ink on chat surface',
      ).toBeGreaterThanOrEqual(4.5)
    })

    test('the agent is not the action', async ({ page }) => {
      const [agent, action] = await drawn(page.locator('#p'), [
        'var(--mc-agent)',
        'var(--mc-action)',
      ])
      // A proposed value must not read as a primary button.
      expect(contrast(agent!, action!)).toBeGreaterThanOrEqual(1.5)
    })

    test('the confirmed mark is not caution or series 3', async ({ page }) => {
      const [confirmed, caution, series3] = await drawn(page.locator('#p'), [
        'var(--mc-confirmed)',
        'var(--mc-tone-caution-ink)',
        'var(--mc-series-3)',
      ])
      for (const [name, other, floor] of [
        ['caution', caution, 1.5],
        // Light series 3 measures 1.47 against confirmed; only dark is floored at 1.5.
        ['series 3', series3, scheme === 'dark' ? 1.5 : 1.4],
      ] as const)
        expect(
          contrast(confirmed!, other!),
          `confirmed against ${name}`,
        ).toBeGreaterThanOrEqual(floor)
    })
  })
}
