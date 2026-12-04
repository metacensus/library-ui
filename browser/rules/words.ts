import { expect, type Locator } from '@playwright/test'

/** A state is said in words, never by colour alone: asserts that every one of
 *  `words` is in what `locator` tells a person who cannot see its colour. That
 *  is its text, visually hidden text counting, and the accessibility tree's
 *  line for it (role, accessible name, accessible description and the state
 *  its role announces, such as `checked` or `selected`), which Chromium,
 *  Firefox and WebKit all print the same way. The line leaves out the two
 *  states a screen reader speaks from an attribute, so `aria-current` counts
 *  as "current" and its value, and `aria-sort` as "sorted" and its value.
 *  Case does not matter. A string is a word or phrase; a RegExp is tested as
 *  it is. */
export async function expectSaidInWords(
  locator: Locator,
  words: string | RegExp | (string | RegExp)[],
) {
  await expect(locator).toBeAttached()
  const spoken = await locator.evaluate((el) => {
    const current = el.getAttribute('aria-current')
    const sort = el.getAttribute('aria-sort')
    return [
      el.textContent,
      current && current !== 'false' ? `current ${current}` : '',
      sort && sort !== 'none' ? `sorted ${sort}` : '',
    ].join('\n')
  })
  const said = `${await locator.ariaSnapshot()}\n${spoken}`
  for (const word of [words].flat()) {
    const found =
      typeof word === 'string'
        ? said.toLowerCase().includes(word.toLowerCase())
        : word.test(said)
    expect(
      found,
      `${String(word)} is said in words, not found in: ${said}`,
    ).toBe(true)
  }
}
