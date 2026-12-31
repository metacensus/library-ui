import { useEffect, useRef, useState } from 'react'
import { cn } from '../../ground/cn.js'
import { SteadyText } from '../../ground/SteadyText.js'
import { useTabIndicator } from './indicator.js'

/** A section of the page: `href` ends in its `#` id, as `/#problem` or
 *  `#problem` does. */
export type SectionBarLink = { href: string; label: string }

/** The element a link's fragment names. */
const target = (href: string) =>
  document.getElementById(decodeURIComponent(href.slice(href.indexOf('#') + 1)))

/** The line a section's top reaches to be in view: the bar's foot where it
 *  sticks, or the page's scroll padding, where a jump to a section lands it,
 *  if lower. SectionBar.astro's script reads it the same way. */
const footOf = (bar: HTMLElement) =>
  Math.max(
    (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight,
    parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) ||
      0,
  )

/** Scrolls the bar, and only the bar, to bring `link` inside its padding,
 *  which is the same at both ends, where the strip is wider than the bar.
 *  SectionBar.astro's script does the same. */
function reveal(bar: HTMLElement, link: HTMLElement) {
  const room = parseFloat(getComputedStyle(bar).paddingInlineStart) || 0
  const b = bar.getBoundingClientRect()
  const l = link.getBoundingClientRect()
  if (l.left < b.left + room) bar.scrollLeft += l.left - b.left - room
  else if (l.right > b.right - room) bar.scrollLeft += l.right - b.right + room
}

/** The section in view: the last whose top has reached the bar's foot; none
 *  before any has. SectionBar.astro's script reads it the same way. */
function sectionInView(bar: HTMLElement, hrefs: string[]) {
  const foot = footOf(bar) + 1
  let found: string | undefined
  for (const href of hrefs) {
    const top = target(href)?.getBoundingClientRect().top
    if (top !== undefined && top <= foot) found = href
  }
  return found
}

/** The page's section bar: a link to each section of one long page, under
 *  `label`, sticking to the viewport's top, which the page's scroll padding
 *  clears so a jump lands below it. Once hydrated, the section in view is
 *  marked `aria-current="location"`, one marker slides to it, and the bar
 *  scrolls sideways, never the page, to keep it in the strip; a click
 *  jumps, with no smooth scroll. SectionBar.astro renders it with no React. */
export function SectionBar({
  links,
  label = 'On this page',
  className,
}: {
  links: SectionBarLink[]
  label?: string
  className?: string
}) {
  const bar = useRef<HTMLElement>(null)
  const [current, setCurrent] = useState<string>()
  const hrefs = links.map((link) => link.href).join(' ')
  useEffect(() => {
    const el = bar.current!
    const list = hrefs.split(' ')
    const update = () => setCurrent(sectionInView(el, list))
    // The band from the viewport's top to the stuck bar's foot: a section
    // crossing into or out of it changes which is in view. A resize moves
    // the foot and the viewport, so it builds the band again.
    let observer: IntersectionObserver | undefined
    const watch = () => {
      observer?.disconnect()
      observer = new IntersectionObserver(update, {
        rootMargin: `0px 0px ${Math.round(footOf(el)) + 1 - innerHeight}px 0px`,
      })
      for (const href of list) {
        const section = target(href)
        if (section) observer.observe(section)
      }
      update()
    }
    watch()
    addEventListener('resize', watch)
    return () => {
      removeEventListener('resize', watch)
      observer?.disconnect()
    }
  }, [hrefs])
  useTabIndicator(bar, current)
  useEffect(() => {
    const link = bar.current!.querySelector<HTMLElement>('[aria-current]')
    if (link) reveal(bar.current!, link)
  }, [current])
  return (
    <nav
      ref={bar}
      aria-label={label}
      className={cn('mc-section-bar', className)}
    >
      {links.map((link) => (
        <a
          key={link.href}
          href={link.href}
          aria-current={link.href === current ? 'location' : undefined}
        >
          <SteadyText>{link.label}</SteadyText>
        </a>
      ))}
      <span className="mc-tab-indicator" aria-hidden="true" />
    </nav>
  )
}
