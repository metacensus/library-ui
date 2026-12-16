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
import type { Button as McButton } from '../../input/Button.js'
import { Tooltip } from '../../input/app/Tooltip.js'
import { panel, type Align } from '../../input/app/panel.js'
import { cn } from '../../ground/cn.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useLayer } from '../../ground/app/layer.js'
import { useOverlayState } from '../../ground/app/overlay.js'

/** What opens a Menu or a Popover: a button, and the panel's place below it. */
export type TriggerProps = {
  trigger: ReactNode
  /** The trigger's accessible name and Tooltip, where its content is an
   *  icon alone. */
  label?: string
  variant?: ComponentProps<typeof McButton>['variant']
  align?: Align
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
  locate: (opener: Element | null) => void,
  haspopup?: 'dialog',
) => {
  const button = (
    <Button
      ref={locate}
      className={cn('mc-button', `mc-button-${variant}`)}
      aria-haspopup={haspopup}
    >
      {trigger}
    </Button>
  )
  return label ? <Tooltip label={label}>{button}</Tooltip> : button
}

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
  usePressableStyle()
  const { locate, raise, portal, layer } = useLayer()
  const overlay = useOverlayState('popover')
  const enabled = items
    .flatMap((i) => ('items' in i ? i.items : [i]))
    .filter((i) => !i.disabled)
    .map((i) => i.id)
  return (
    <MenuTrigger {...overlay}>
      {triggerButton(trigger, locate)}
      {layer}
      <Popover
        ref={raise}
        {...panel({ ...trigger, surface: true })}
        UNSTABLE_portalContainer={portal}
      >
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
