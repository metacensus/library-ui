import type { Page } from '@playwright/test'

/** The baseline, in px from the viewport's top, of the first text under the
 *  first element each selector matches, or, for a selector after `line:`, of
 *  the line that element's own inline content sits on, wherever a child
 *  such as a chip puts its baseline. A text's box spans its font's ascent
 *  and descent, so its baseline sits the same fraction down the box at any
 *  size; that fraction is read from a probe in the text's own face. */
export const baselines = (page: Page, selectors: string[]) =>
  page.evaluate((selectors) => {
    const textOf = (el: Element) => {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (n) =>
        n.textContent!.trim()
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT,
      )
      return walk.nextNode()!
    }
    const box = (text: Node) => {
      const range = document.createRange()
      range.selectNodeContents(text)
      return range.getBoundingClientRect()
    }
    /** Where the baseline sits down a text's box in `el`'s own face, which
     *  a fallback may pick per weight. */
    const fractionIn = (el: Element) => {
      const style = getComputedStyle(el)
      const probe = document.createElement('div')
      probe.style.fontFamily = style.fontFamily
      probe.style.fontSize = style.fontSize
      probe.style.fontWeight = style.fontWeight
      probe.style.fontStyle = style.fontStyle
      probe.style.lineHeight = style.lineHeight
      probe.append('x')
      const mark = document.createElement('span')
      mark.style.display = 'inline-block'
      probe.append(mark)
      document.body.append(probe)
      const ref = box(probe.firstChild!)
      const fraction = (mark.getBoundingClientRect().top - ref.top) / ref.height
      probe.remove()
      return fraction
    }
    return selectors.map((s) => {
      if (s.startsWith('line:')) {
        const el = document.querySelector(s.slice(5))!
        const mark = document.createElement('span')
        mark.style.display = 'inline-block'
        el.append(mark)
        const top = mark.getBoundingClientRect().top
        mark.remove()
        return top
      }
      const text = textOf(document.querySelector(s)!)
      const r = box(text)
      return r.top + fractionIn(text.parentElement!) * r.height
    })
  }, selectors)
