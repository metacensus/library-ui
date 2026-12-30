import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../ground/cn.js'
import { Rail, type RailSection } from './Rail.js'

/** A `RailSection` whose icon is required: at rest the icon is all a
 *  HoverRail shows of it. */
export type HoverRailSection = RailSection & { icon: ReactNode }

/** A `Rail` that rests narrowed to its icons and opens to icons and labels,
 *  over the page beside it, while the pointer is over it or keyboard focus
 *  is inside it; the page never reflows. Each link is named by its label in
 *  both states. On a narrow screen, or one without a fine pointer to hover
 *  with, it is a `Rail` as it stands. Put it in a `SectionShell`, whose first
 *  column narrows to fit it. */
export function HoverRail({
  sections,
  footerSections,
  className,
  ...rest
}: Omit<
  ComponentProps<typeof Rail>,
  'sections' | 'footerSections' | 'collapsible'
> & {
  sections: HoverRailSection[]
  footerSections?: HoverRailSection[]
}) {
  return (
    <Rail
      {...rest}
      sections={sections}
      footerSections={footerSections}
      className={cn('mc-rail-hover', className)}
    />
  )
}
