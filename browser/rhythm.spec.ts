import { expect, test, type Locator } from '@playwright/test'
import {
  expectHeadingSpace,
  expectProximity,
  expectStacked,
} from './rules/rhythm.js'

// Each rule passes over the spacing tokens and fails once they are broken.
const fixture = `
<main class="mc-type-body">
  <section id="first">
    <p>The last line of the section before.</p>
    <h2 class="mc-type-heading">A heading</h2>
    <p>The first line of the section it opens.</p>
  </section>
  <div id="pair">
    <p class="mc-type-subheading">A title</p>
    <p class="mc-type-caption">Its caption</p>
  </div>
  <div id="groups">
    <div class="group"><span>One</span><span>Two</span></div>
    <div class="group"><span>Three</span><span>Four</span></div>
  </div>
</main>
<style>
  #root p, #root h2 { margin: 0; }
  #first h2 {
    margin: var(--mc-space-heading-above) 0 var(--mc-space-heading-below);
  }
  #groups { display: grid; gap: var(--mc-gap-between); }
  .group { display: flex; gap: var(--mc-gap-within); }
</style>`

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate((html) => {
    document.getElementById('root')!.innerHTML = html
  }, fixture)
})

test('a heading with twice the space above as below passes, and even space fails', async ({
  page,
}) => {
  const heading = page.locator('#first h2')
  await expectHeadingSpace(heading)
  await heading.evaluate((el) => (el.style.margin = '1rem 0'))
  await expect(expectHeadingSpace(heading)).rejects.toThrow()
})

test('a caption on its title passes, and one a line away fails', async ({
  page,
}) => {
  const [title, caption] = [
    page.locator('#pair p').first(),
    page.locator('#pair p').last(),
  ]
  await expectStacked(title, caption)
  await caption.evaluate((el) => (el.style.marginTop = 'var(--mc-line)'))
  await expect(expectStacked(title, caption)).rejects.toThrow()
})

test('groups three times their inner gap apart pass, and evenly spaced ones fail', async ({
  page,
}) => {
  const groups = page.locator('.group')
  const within: [Locator, Locator] = [
    groups.first().locator('span').first(),
    groups.first().locator('span').last(),
  ]
  const between: [Locator, Locator] = [groups.first(), groups.last()]
  await expectProximity(within, between)
  await page
    .locator('#groups')
    .evaluate((el) => (el.style.gap = 'var(--mc-gap-within)'))
  await expect(expectProximity(within, between)).rejects.toThrow()
})
