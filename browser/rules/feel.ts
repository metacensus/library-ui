import type { Page } from '@playwright/test'

const before = '[data-before]'

/** Names each scroller that hands its overscroll on, as tag#id.class. A
 *  `::details-content` is named when both its axes compute `auto`, as its
 *  overflow cannot be measured. */
export const uncontainedScrollers = (page: Page): Promise<string[]> =>
  page.evaluate((before) => {
    const name = (el: Element) =>
      el.localName +
      (el.id ? `#${el.id}` : '') +
      [...el.classList].map((c) => `.${c}`).join('')
    const scrolls = (value: string) => value === 'auto' || value === 'scroll'
    const out: string[] = []
    for (const el of document.querySelectorAll('*')) {
      if (el === document.documentElement || el === document.body) continue
      if (el.closest(before)) continue
      if (el instanceof HTMLDetailsElement) {
        const c = getComputedStyle(el, '::details-content')
        if (
          (scrolls(c.overflowX) || scrolls(c.overflowY)) &&
          c.overscrollBehaviorX === 'auto' &&
          c.overscrollBehaviorY === 'auto'
        )
          out.push(`${name(el)}::details-content`)
      }
      if (!el.getClientRects().length) continue
      const c = getComputedStyle(el)
      const x = scrolls(c.overflowX)
      const y = scrolls(c.overflowY)
      if (!x && !y) continue
      const bare =
        c.overscrollBehaviorX === 'auto' && c.overscrollBehaviorY === 'auto'
      const open =
        (x &&
          c.overscrollBehaviorX === 'auto' &&
          el.scrollWidth > el.clientWidth) ||
        (y &&
          c.overscrollBehaviorY === 'auto' &&
          el.scrollHeight > el.clientHeight)
      if (bare || open) out.push(name(el))
    }
    return out
  }, before)

/** Text of figures that sets no tabular numerals, each with why. */
const proportional = [
  { selector: '.mc-pdf-text', reason: "an overlay of the paper's own glyphs" },
  {
    selector: 'sup',
    reason: 'a footnote mark or an exponent names, and does not line up',
  },
  { selector: '.mc-chip', reason: 'a chip labels, whatever its label spells' },
  { selector: '.mc-button', reason: 'a button names the value it sets' },
]

/** Controls that draw no library ring under keyboard focus, each with why. */
const ringless = [
  {
    selector: '.mc-chart-mark',
    reason: "a mark takes focus by its hit area's stroke",
  },
  {
    selector: '.mc-table :is(tr, th, td)[data-rac]',
    reason:
      "a script's click in the sampler's grids leaves the arrow keys no cell to move from, so the walk cannot reach a cell as a keyboard does; data-table.spec holds the ring of a cell reached by arrow keys",
  },
  {
    selector: '.mc-pdf-mark',
    reason: 'a mark rings through its `.mc-pdf-ring` child',
  },
]

/** Focuses each control in the Tab order and each roving item of a composite
 *  as a keyboard does, and names those for which not exactly one of the control,
 *  its ancestors and its next sibling starts to draw the library ring, and
 *  those whose ring a clipping ancestor cuts off. */
export const focusRings = (
  page: Page,
): Promise<{ unringed: string[]; clipped: string[] }> =>
  page.evaluate(
    async ([before, ringless]) => {
      const name = (el: Element) =>
        el.localName +
        (el.id ? `#${el.id}` : '') +
        [...el.classList].map((c) => `.${c}`).join('') +
        ` "${(el.textContent ?? '').trim().slice(0, 30)}"`
      // Two tasks, for React Aria's state to reach the DOM.
      const once = () =>
        new Promise((resolve) => {
          const channel = new MessageChannel()
          channel.port1.onmessage = resolve
          channel.port2.postMessage(null)
        })
      const task = async () => {
        await once()
        await once()
      }
      // A focus that scrolls settles before its ring is measured.
      const still = document.createElement('style')
      still.textContent = '*{scroll-behavior:auto!important}'
      document.head.append(still)
      // The ring's tokens as `el` sees them: a variant may set its own colour.
      const probe = document.createElement('div')
      probe.style.cssText =
        'position:fixed;outline-style:solid;outline-width:var(--mc-focus-width);outline-color:var(--mc-focus-color)'
      const drawn = (el: Element) => {
        const c = getComputedStyle(el)
        if (c.outlineStyle !== 'solid') return false
        const r = el.getBoundingClientRect()
        if (r.width < 4 || r.height < 4) return false
        let host: Element | null = el
        while (
          host &&
          !(
            host instanceof HTMLElement &&
            !host.matches('input, img, select, textarea')
          )
        )
          host = host.parentElement
        host!.append(probe)
        const { outlineWidth, outlineColor } = getComputedStyle(probe)
        probe.remove()
        return (
          c.outlineWidth === outlineWidth && c.outlineColor === outlineColor
        )
      }
      const tabbable =
        'a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex], [contenteditable=true], [contenteditable=""]'
      const roving =
        '[role=tab], [role=treeitem], [role=row], [role=gridcell], [role=option], [role=menuitem], [role=radio]'
      const candidates = new Set<HTMLElement>()
      for (const el of document.querySelectorAll<HTMLElement>(tabbable))
        if (el.tabIndex >= 0) candidates.add(el)
      for (const el of document.querySelectorAll<HTMLElement>(roving))
        candidates.add(el)
      // React Aria marks focus visible once a key has been pressed.
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }),
      )
      const unringed: string[] = []
      const clipped: string[] = []
      for (const el of candidates) {
        if (el.closest(before)) continue
        if (el.closest(ringless.map((e) => e.selector).join(','))) continue
        if (
          !el.getClientRects().length ||
          getComputedStyle(el).visibility !== 'visible' ||
          el.closest('[inert]') ||
          (el as HTMLButtonElement).disabled
        )
          continue
        const around: Element[] = []
        for (let n: Element | null = el; n; n = n.parentElement) around.push(n)
        if (el.nextElementSibling) around.push(el.nextElementSibling)
        const was = around.map(drawn)
        el.focus({ focusVisible: true })
        if (document.activeElement !== el) continue
        await task()
        await Promise.all(
          document
            .getAnimations()
            .filter(
              (a) => a.effect?.getComputedTiming().iterations !== Infinity,
            )
            .map((a) => a.finished.catch((cancelled: unknown) => cancelled)),
        )
        // A focus a composite hands to another element is that element's to ring.
        if (document.activeElement !== el) {
          ;(document.activeElement as HTMLElement | null)?.blur()
          continue
        }
        const now = around.filter((n, i) => !was[i] && drawn(n))
        if (now.length !== 1) {
          unringed.push(
            `${name(el)} (${now.length} rings${now.length ? `: ${now.map(name).join(', ')}` : ''})`,
          )
        } else {
          const ring = now[0]!
          const c = getComputedStyle(ring)
          const out = parseFloat(c.outlineWidth) + parseFloat(c.outlineOffset)
          const r = ring.getBoundingClientRect()
          for (let n = ring.parentElement; n; n = n.parentElement) {
            const o = getComputedStyle(n)
            if (o.overflowX === 'visible' && o.overflowY === 'visible') continue
            const v = n.getBoundingClientRect()
            const x = v.left + n.clientLeft
            const y = v.top + n.clientTop
            const inside =
              r.left >= x - 0.5 &&
              r.top >= y - 0.5 &&
              r.right <= x + n.clientWidth + 0.5 &&
              r.bottom <= y + n.clientHeight + 0.5
            // A control a scroller cuts in two is the scroll's, not the ring's.
            if (
              inside &&
              (r.left - out < x - 0.5 ||
                r.top - out < y - 0.5 ||
                r.right + out > x + n.clientWidth + 0.5 ||
                r.bottom + out > y + n.clientHeight + 0.5)
            ) {
              clipped.push(`${name(ring)} in ${name(n)}`)
              break
            }
          }
        }
        el.blur()
        await task()
      }
      still.remove()
      return { unringed, clipped }
    },
    [before, ringless] as const,
  )

const controls = `button, summary, input[type=button], input[type=submit], input[type=reset], [role=button], [role=tab], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=option], [role=treeitem], [role=switch], [role=radio], [role=checkbox], nav a[href]`

/** Names each control role whose label can be selected: it computes a
 *  `user-select` other than `none`, or holds a descendant that computes
 *  `text`, `all` or `contain`. */
export const selectableControls = (page: Page): Promise<string[]> =>
  page.evaluate(
    ([before, controls]) => {
      const name = (el: Element) =>
        el.localName +
        (el.id ? `#${el.id}` : '') +
        [...el.classList].map((c) => `.${c}`).join('')
      const found = new Set<Element>(document.querySelectorAll(controls))
      for (const input of document.querySelectorAll<HTMLInputElement>(
        'input[type=checkbox], input[type=radio]',
      ))
        for (const label of input.labels ?? []) found.add(label)
      const out: string[] = []
      for (const el of found) {
        if (el.closest(before) || !el.getClientRects().length) continue
        // A visually hidden control, as React Aria's Dismiss button, has no label to see.
        const cs = getComputedStyle(el)
        const box = el.getBoundingClientRect()
        const inner = (sides: string[], size: number) =>
          size -
          sides.reduce((sum, s) => sum + parseFloat(cs.getPropertyValue(s)), 0)
        if (
          (inner(
            [
              'padding-left',
              'padding-right',
              'border-left-width',
              'border-right-width',
            ],
            box.width,
          ) <= 1 &&
            inner(
              [
                'padding-top',
                'padding-bottom',
                'border-top-width',
                'border-bottom-width',
              ],
              box.height,
            ) <= 1) ||
          cs.clip.replace(/\s/g, '') === 'rect(0px,0px,0px,0px)' ||
          cs.clipPath.replace(/\s/g, '') === 'inset(50%)'
        )
          continue
        const bad = (e: Element) => getComputedStyle(e).userSelect
        if (
          bad(el) !== 'none' ||
          [...el.querySelectorAll('*')].some((d) =>
            ['text', 'all', 'contain'].includes(bad(d)),
          )
        )
          out.push(
            `${name(el)} < ${el.parentElement?.closest('[class]')?.className ?? ''}`,
          )
      }
      return out
    },
    [before, controls] as const,
  )

/** Names the parent of each text node made only of figures, with their
 *  separators and signs, outside `code`, `pre`, `kbd` and `samp`, whose
 *  figures are not tabular. */
export const proportionalFigures = (page: Page): Promise<string[]> =>
  page.evaluate(
    ([before, proportional]) => {
      const name = (el: Element) =>
        el.localName +
        (el.id ? `#${el.id}` : '') +
        [...el.classList].map((c) => `.${c}`).join('')
      const figures = /^[\s+\-−–.,:/%\d]*\d[\s+\-−–.,:/%\d]*$/
      const out = new Set<string>()
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      )
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const parent = n.parentElement
        if (!parent || !figures.test(n.textContent ?? '')) continue
        if (
          parent.closest(
            `${before}, code, pre, kbd, samp, script, style, ${proportional.map((e) => e.selector).join(',')}`,
          )
        )
          continue
        if (!parent.getClientRects().length) continue
        if (
          !getComputedStyle(parent).fontVariantNumeric.includes('tabular-nums')
        )
          out.add(
            `${name(parent)} ${JSON.stringify(n.textContent!.trim().slice(0, 20))} < ${parent.closest('[class]')?.className ?? ''}`,
          )
      }
      return [...out]
    },
    [before, proportional] as const,
  )

/** Names each rendered `h1`–`h6` and `[role=heading]` whose `text-wrap-style`
 *  is not `balance`. */
export const balancedHeadings = (page: Page): Promise<string[]> =>
  page.evaluate(
    ([before]) => {
      const name = (el: Element) =>
        el.localName +
        (el.id ? `#${el.id}` : '') +
        [...el.classList].map((c) => `.${c}`).join('')
      const out: string[] = []
      for (const el of document.querySelectorAll(
        'h1, h2, h3, h4, h5, h6, [role=heading]',
      )) {
        if (el.closest(before) || !el.getClientRects().length) continue
        if (
          getComputedStyle(el).getPropertyValue('text-wrap-style') !== 'balance'
        )
          out.push(
            `${name(el)} < ${el.parentElement?.closest('[class]')?.className ?? ''}`,
          )
      }
      return out
    },
    [before] as const,
  )

/** Names the parent of each text node holding a token of 12 or more characters
 *  with no space, hyphen or slash, whose `overflow-wrap` is `normal` and
 *  `word-break` is not `break-all`. A line that is `nowrap` or `pre`, or
 *  truncated by an ellipsis, keeps its own end. */
export const unbreakableText = (page: Page): Promise<string[]> =>
  page.evaluate(
    ([before]) => {
      const name = (el: Element) =>
        el.localName +
        (el.id ? `#${el.id}` : '') +
        [...el.classList].map((c) => `.${c}`).join('')
      const out = new Set<string>()
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      )
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const parent = n.parentElement
        if (
          !parent ||
          !(n.textContent ?? '').split(/[\s\-/]+/).some((t) => t.length >= 12)
        )
          continue
        if (
          parent.closest(`${before}, script, style`) ||
          !parent.getClientRects().length
        )
          continue
        const c = getComputedStyle(parent)
        if (c.overflowWrap !== 'normal' || c.wordBreak === 'break-all') continue
        if (c.whiteSpace === 'nowrap' || c.whiteSpace === 'pre') continue
        if (c.textOverflow === 'ellipsis') continue
        out.add(
          `${name(parent)} ${JSON.stringify((n.textContent ?? '').trim().slice(0, 20))} < ${parent.closest('[class]')?.className ?? ''}`,
        )
      }
      return [...out]
    },
    [before] as const,
  )

/** Prose that wraps without `pretty`, each with why. */
const unpretty = [
  { selector: 'code, pre, samp, kbd', reason: 'the author broke those lines' },
  { selector: '.mc-pdf-text', reason: "the paper's own breaks" },
  { selector: 'table', reason: 'a column is sized by its content' },
  {
    selector: '[contenteditable]',
    reason: 'the caret moves as lines re-pair',
  },
]

/** Names each `p`, `li`, `dd`, `blockquote` and `figcaption` whose own text
 *  nodes range over two or more lines and whose `text-wrap-style` is neither
 *  `pretty` nor `balance`. */
export const prettyProse = (page: Page): Promise<string[]> =>
  page.evaluate(
    ([before, unpretty]) => {
      const name = (el: Element) =>
        el.localName +
        (el.id ? `#${el.id}` : '') +
        [...el.classList].map((c) => `.${c}`).join('')
      const out: string[] = []
      for (const el of document.querySelectorAll(
        'p, li, dd, blockquote, figcaption',
      )) {
        if (
          el.closest(
            `${before}, ${unpretty.map((e) => e.selector).join(',')}`,
          ) ||
          !el.getClientRects().length
        )
          continue
        const style = getComputedStyle(el).getPropertyValue('text-wrap-style')
        if (style === 'pretty' || style === 'balance') continue
        const range = document.createRange()
        const wraps = [...el.childNodes].some((n) => {
          if (n.nodeType !== Node.TEXT_NODE || !(n.textContent ?? '').trim())
            return false
          range.selectNodeContents(n)
          return (
            new Set(
              [...range.getClientRects()]
                .filter((r) => r.width > 0)
                .map((r) => Math.round(r.top)),
            ).size > 1
          )
        })
        if (wraps)
          out.push(
            `${name(el)} < ${el.parentElement?.closest('[class]')?.className ?? ''}`,
          )
      }
      return out
    },
    [before, unpretty] as const,
  )
