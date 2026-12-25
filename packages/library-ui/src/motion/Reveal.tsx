import { useState, type HTMLAttributes } from 'react'
import { cn } from '../ground/cn.js'
import { useArrival } from './arrival.js'

type RevealProps = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'article' | 'aside' | 'figure' | 'li'
}

/** Fades its children in and lifts them 1rem the first time they scroll into view. */
export function Reveal({ as: Tag = 'div', className, ...props }: RevealProps) {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const arrival = useArrival(element)

  return (
    <Tag
      ref={setElement}
      className={cn(
        'mc-reveal',
        arrival !== 'shown' && `mc-reveal-${arrival}`,
        className,
      )}
      {...props}
    />
  )
}
