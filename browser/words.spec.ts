import { expect, test, type Page } from '@playwright/test'
import { expectSaidInWords } from './rules/words'

/** States said in words, and states said by colour alone or not said. */
const mount = (page: Page) =>
  page.evaluate(() => {
    document.getElementById('root')!.innerHTML = `<main><h1>Words</h1>
      <style>.red{color:red}.gone{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}</style>
      <ul>
        <li id="visible">Done: Draft</li>
        <li id="hidden"><span class="gone">Done: </span>Draft</li>
        <li id="named" role="img" aria-label="Done: Draft"></li>
        <li id="checked"><input type="checkbox" checked aria-label="Draft" /></li>
        <li id="colour" class="red">Draft</li>
        <li><a id="current" href="#" aria-current="page">Draft</a></li>
        <li id="described"><button aria-describedby="why">Draft</button><span id="why" class="gone">Done</span></li>
        <li id="ariahidden"><span aria-hidden="true">Done</span> Draft</li>
        <li id="unchecked"><input type="checkbox" aria-label="Draft" /></li>
        <li><a id="notcurrent" href="#">Draft</a></li>
      </ul></main>`
  })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await mount(page)
})

test('words in the text, in visually hidden text, in the accessible name or in the announced state pass', async ({
  page,
}) => {
  await expectSaidInWords(page.locator('#visible'), 'Done')
  await expectSaidInWords(page.locator('#hidden'), 'Done: Draft')
  await expectSaidInWords(page.locator('#named'), ['done', /draft/i])
  await expectSaidInWords(page.locator('#checked input'), 'checked')
  await expectSaidInWords(page.locator('#current'), 'current')
  await expectSaidInWords(page.locator('#described button'), 'Done')
})

test('a state that is a colour alone fails, and so does a word that is not said', async ({
  page,
}) => {
  await expect(
    expectSaidInWords(page.locator('#colour'), 'Done'),
  ).rejects.toThrow(/said in words/)
  await expect(
    expectSaidInWords(page.locator('#notcurrent'), 'current'),
  ).rejects.toThrow(/said in words/)
  await expect(
    expectSaidInWords(page.locator('#ariahidden'), 'Done'),
  ).rejects.toThrow(/said in words/)
  await expect(
    expectSaidInWords(page.locator('#unchecked input'), 'checked'),
  ).rejects.toThrow(/said in words/)
  await expect(
    expectSaidInWords(page.locator('#hidden'), ['Done', 'Late']),
  ).rejects.toThrow(/Late/)
})
