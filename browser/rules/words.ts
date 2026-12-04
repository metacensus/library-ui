import { expect, type Locator } from '@playwright/test'

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A word as a whole word, case apart, and not one a "not" turns round, so
 *  "done" is not in "Not done" and "checked" is not in "unchecked". */
const whole = (word: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])(?<!\\bnot\\s+)${escape(word)}(?![\\p{L}\\p{N}])`,
    'iu',
  )

/** Two states a screen reader speaks from an attribute the accessibility
 *  tree's line leaves out: `aria-current` counts as "current" and its value,
 *  `aria-sort` as "sorted" and its value. */
export async function expectSaidInWords(
  locator: Locator,
  words: string | RegExp | (string | RegExp)[],
) {
  await expect(locator).toBeAttached()
  const spoken = await locator.evaluate((el) => {
    const text = (ids: string | null) =>
      (ids ?? '')
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent ?? '')
    const current = el.getAttribute('aria-current')
    const sort = el.getAttribute('aria-sort')
    return [
      el.getAttribute('aria-description'),
      ...text(el.getAttribute('aria-describedby')),
      current && current !== 'false' ? `current ${current}` : '',
      sort && sort !== 'none' ? `sorted ${sort}` : '',
    ].join('\n')
  })
  const said = `${await locator.ariaSnapshot()}\n${spoken}`
  for (const word of [words].flat()) {
    const found =
      typeof word === 'string' ? whole(word).test(said) : word.test(said)
    expect(
      found,
      `${String(word)} is said in words, not found in: ${said}`,
    ).toBe(true)
  }
}
