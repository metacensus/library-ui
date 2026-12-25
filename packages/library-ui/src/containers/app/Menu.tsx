import type { ComponentProps, ReactNode } from 'react'
import { Button } from 'react-aria-components/Button'
import {
  Header,
  Keyboard,
  Menu as AriaMenu,
  MenuItem,
  MenuSection,
  MenuTrigger,
  Popover,
  Text,
} from 'react-aria-components/Menu'
import type { Button as McButton } from '../../input/Button.js'
import { Tooltip } from '../../input/app/Tooltip.js'
import { panel, usePanel, type Align } from '../../input/app/panel.js'
import { cn } from '../../ground/cn.js'
import { ChevronRightIcon } from '../../glyphs/icons/ChevronRightIcon.js'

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

type Item<K> = {
  id: K
  label: string
  /** A drawn icon from library-ui, before the label. */
  icon?: ReactNode
  /** A second line, in the secondary ink. */
  description?: string
  /** The keys that take it, drawn at the end: "⌘K". */
  shortcut?: string
  /** It destroys, discards or cannot be undone: drawn in Garnet, in a last
   *  section of its own. */
  danger?: boolean
  disabled?: boolean
}
type Section<K> = { title: string; items: Item<K>[] }

type MenuProps<K extends string> = TriggerProps & {
  items: (Item<K> | Section<K>)[]
  onAction?: (id: K) => void
} & (
    | { selected?: undefined; onSelectionChange?: undefined }
    | { selected: K[]; onSelectionChange: (ids: K[]) => void }
  )

/** The trigger's button, shared with Popover; a menu's ends in a chevron
 *  that turns while it is open. */
export const triggerButton = (
  { trigger, label, variant = 'secondary' }: TriggerProps,
  haspopup?: 'dialog',
) => {
  const menu = haspopup === undefined
  const button = (
    <Button
      className={cn(
        'mc-button',
        `mc-button-${variant}`,
        menu && 'mc-button-icon-end mc-menu-trigger',
      )}
      aria-haspopup={haspopup}
    >
      {trigger}
      {menu && (
        <span aria-hidden="true" className="mc-button-glyph-end">
          <ChevronRightIcon className="mc-menu-chevron" />
        </span>
      )}
    </Button>
  )
  return label ? <Tooltip label={label}>{button}</Tooltip> : button
}

const option = <K extends string>(item: Item<K>) => (
  <MenuItem
    key={item.id}
    id={item.id}
    textValue={item.label}
    className={cn('mc-menu-item', item.danger && 'mc-menu-item-danger')}
    isDisabled={item.disabled}
  >
    {item.icon && <span className="mc-menu-icon">{item.icon}</span>}
    <span className="mc-menu-words">
      <Text slot="label">{item.label}</Text>
      {item.description && (
        <Text slot="description" className="mc-menu-description">
          {item.description}
        </Text>
      )}
    </span>
    {item.shortcut && (
      <Keyboard className="mc-menu-shortcut">{item.shortcut}</Keyboard>
    )}
  </MenuItem>
)

/** A list of actions opened from a trigger, growing from it. With
 *  `selected`, its items are checkboxes, and a toggle reports the new set.
 *  Its `danger` items gather in a last section, after a hairline. */
export function Menu<K extends string>({
  items,
  onAction,
  selected,
  onSelectionChange,
  ...trigger
}: MenuProps<K>) {
  const all = items.flatMap((i) => ('items' in i ? i.items : [i]))
  const enabled = all.filter((i) => !i.disabled).map((i) => i.id)
  const safe = (list: Item<K>[]) => list.filter((i) => !i.danger)
  const danger = all.filter((i) => i.danger)
  const { layer, portal } = usePanel()
  return (
    <MenuTrigger>
      {triggerButton(trigger)}
      <Popover {...portal} {...panel(trigger)}>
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
            'items' in i
              ? safe(i.items).length > 0 && (
                  <MenuSection key={i.title} id={i.title}>
                    <Header className="mc-menu-header">{i.title}</Header>
                    {safe(i.items).map(option)}
                  </MenuSection>
                )
              : i.danger
                ? null
                : option(i),
          )}
          {danger.length > 0 && (
            <MenuSection id="mc-menu-danger">{danger.map(option)}</MenuSection>
          )}
        </AriaMenu>
      </Popover>
      {layer}
    </MenuTrigger>
  )
}
