import type { Page } from '@playwright/test'

/** The baseline, in px from the viewport's top, of the first text under the
 *  first element each selector matches, or, for a selector after `line:`, of
 *  the line that element's own inline content sits on, wherever a child
 *  such as a chip puts its baseline. A text is read by an empty
 *  inline-block set just before it, whose foot is its line's baseline in
 *  any face. Where the text is a flex or grid item of its own, which such a
 *  mark would not join, its box spans its font's ascent and descent, so its
 *  baseline sits the same fraction down the box as in a probe of its face. */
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
    /** Where the baseline sits down a text's box in `el`'s face. */
    const fractionIn = (el: Element) => {
      const style = getComputedStyle(el)
      const probe = document.createElement('div')
      for (const key of [
        'fontFamily',
        'fontSize',
        'fontWeight',
        'fontStyle',
        'lineHeight',
      ] as const)
        probe.style[key] = style[key]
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
      const parent = text.parentElement!
      if (!/flex|grid/.test(getComputedStyle(parent).display)) {
        const mark = document.createElement('span')
        mark.style.display = 'inline-block'
        parent.insertBefore(mark, text)
        const top = mark.getBoundingClientRect().top
        mark.remove()
        return top
      }
      const r = box(text)
      return r.top + fractionIn(parent) * r.height
    })
  }, selectors)
