import type { ComponentProps, ReactNode } from 'react'
import { Button } from 'react-aria-components/Button'
import {
  Header,
  Menu as AriaMenu,
  MenuItem,
  MenuSection,
  MenuTrigger,
  Popover,
} from 'react-aria-components/Menu'
import type { Button as McButton } from '../../controls/Button.js'
import { Tooltip } from '../../controls/app/Tooltip.js'
import { cn } from '../../foundations/cn.js'

/** What opens a Menu or a Popover: a button, and the panel's place below it. */
export type TriggerProps = {
  trigger: ReactNode
  /** The trigger's accessible name and Tooltip, where its content is an
   *  icon alone. */
  label?: string
  variant?: ComponentProps<typeof McButton>['variant']
  /** The trigger's edge the panel lines up with. */
  align?: 'start' | 'end'
  /** On the panel, to size it. */
  className?: string
}

type Item<K> = { id: K; label: string; disabled?: boolean }
type Section<K> = { title: string; items: Item<K>[] }

type MenuProps<K extends string> = TriggerProps & {
  items: (Item<K> | Section<K>)[]
  onAction?: (id: K) => void
} & (
    | { selected?: undefined; onSelectionChange?: undefined }
    | { selected: K[]; onSelectionChange: (ids: K[]) => void }
  )

/** The trigger's button, shared with Popover. */
export const triggerButton = (
  { trigger, label, variant = 'secondary' }: TriggerProps,
  haspopup?: 'dialog',
) => {
  const button = (
    <Button
      className={cn('mc-button', `mc-button-${variant}`)}
      aria-haspopup={haspopup}
    >
      {trigger}
    </Button>
  )
  return label ? <Tooltip label={label}>{button}</Tooltip> : button
}

/** The panel's place and class, shared with Popover and EntityRef's preview.
 *  React Aria sets a z-index inline; dropping it leaves `.mc-popover`'s layer. */
export const panel = ({
  align = 'start',
  className,
}: Pick<TriggerProps, 'align' | 'className'>) => ({
  placement: `bottom ${align}` as const,
  className: cn('mc-popover', className),
  style: { zIndex: undefined },
})

const option = <K extends string>(item: Item<K>) => (
  <MenuItem
    key={item.id}
    id={item.id}
    className="mc-menu-item"
    isDisabled={item.disabled}
  >
    {item.label}
  </MenuItem>
)

/** A list of actions opened from a trigger. With `selected`, its items are
 *  checkboxes, and a toggle reports the new set. */
export function Menu<K extends string>({
  items,
  onAction,
  selected,
  onSelectionChange,
  ...trigger
}: MenuProps<K>) {
  const enabled = items
    .flatMap((i) => ('items' in i ? i.items : [i]))
    .filter((i) => !i.disabled)
    .map((i) => i.id)
  return (
    <MenuTrigger>
      {triggerButton(trigger)}
      <Popover {...panel(trigger)}>
        <AriaMenu
          className="mc-menu"
          onAction={(id) => onAction?.(id as K)}
          selectionMode={selected ? 'multiple' : undefined}
          selectedKeys={selected}
          onSelectionChange={(keys) =>
            onSelectionChange?.(keys === 'all' ? enabled : ([...keys] as K[]))
          }
        >
          {items.map((i) =>
            'items' in i ? (
              <MenuSection key={i.title} id={i.title}>
                <Header className="mc-menu-header">{i.title}</Header>
                {i.items.map(option)}
              </MenuSection>
            ) : (
              option(i)
            ),
          )}
        </AriaMenu>
      </Popover>
    </MenuTrigger>
  )
}
