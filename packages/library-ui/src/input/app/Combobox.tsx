import { useCallback, useState, type ReactNode, type Ref } from 'react'
import {
  ComboBox,
  Input,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  Popover,
} from 'react-aria-components/ComboBox'
import { Header } from 'react-aria-components/ListBox'
import { CheckIcon } from '../../glyphs/icons/CheckIcon.js'
import { cn } from '../../ground/cn.js'
import { useControl, useLabelId } from '../form.js'
import { panel } from './panel.js'

export type ComboboxSection<T> = { title: string; items: readonly T[] }

type ComboboxProps<T, K extends string> = {
  /** The records as they come; or `sections`, each under a heading. */
  items?: readonly T[]
  sections?: readonly ComboboxSection<T>[]
  itemKey: (item: T) => K
  /** The option's accessible name, and the text the filter matches. */
  itemLabel: (item: T) => string
  /** Draws the option; default its label. */
  renderItem?: (item: T) => ReactNode
  itemDisabled?: (item: T) => boolean
  /** Picked: controlled with `value`, `null` picking none, else not. */
  value?: NoInfer<K> | null
  defaultValue?: NoInfer<K> | null
  onChange?: (key: NoInfer<K> | null, item: T | undefined) => void
  /** The typed text, controlled where the consumer fetches matches. */
  inputValue?: string
  onInputChange?: (text: string) => void
  /** Default true: contains, case- and accent-insensitive in the locale.
   *  False: items arrive filtered. */
  filter?: boolean
  /** Default 'input'; 'focus' opens the list as the input takes focus. */
  openOn?: 'input' | 'focus'
  /** Submits the picked key. */
  name?: string
  placeholder?: string
  disabled?: boolean
  /** The list's text when nothing matches. */
  emptyLabel?: string
  id?: string
  /** Its name outside a Field; inside one, the Field's Label names it. */
  'aria-label'?: string
  'aria-describedby'?: string
  className?: string
  ref?: Ref<HTMLInputElement>
}

/** A text input that filters a list of records and picks one, the ARIA
 *  combobox with a listbox popup. Inside a Field it takes the Field's id,
 *  label, description and error. Many picks are a Combobox whose picks become
 *  removable Chips. */
export function Combobox<T, K extends string = string>({
  items = [],
  sections,
  itemKey,
  itemLabel,
  renderItem = itemLabel,
  itemDisabled,
  onChange,
  filter = true,
  openOn = 'input',
  placeholder,
  disabled,
  emptyLabel = 'No matches',
  className,
  ref,
  ...props
}: ComboboxProps<T, K>) {
  const control = useControl(props)
  const labelId = useLabelId()
  // A modal `<dialog>` sits in the top layer, above anything portalled to the
  // body and with the rest inert, and clips what overflows it. So inside one
  // the list portals into a layer in it, an empty box at the viewport's
  // corner that shows in the top layer while the list is open. React Aria
  // places the list within that box, which every engine reports as the
  // list's offset parent.
  const [inDialog, setInDialog] = useState(false)
  const [layer, setLayer] = useState<HTMLDivElement | null>(null)
  const place = useCallback(
    (combobox: HTMLDivElement | null) =>
      setInDialog(Boolean(combobox?.closest('dialog'))),
    [],
  )
  const raise = useCallback(
    (panel: HTMLElement | null) => {
      if (!layer) return
      const shown = layer.matches(':popover-open')
      if (panel && !shown) layer.showPopover()
      else if (!panel && shown) layer.hidePopover()
    },
    [layer],
  )
  const all = sections ? sections.flatMap((s) => s.items) : items
  const option = (item: T) => (
    <ListBoxItem
      key={itemKey(item)}
      id={itemKey(item)}
      textValue={itemLabel(item)}
      isDisabled={itemDisabled?.(item)}
      className="mc-combobox-option"
    >
      {({ isSelected }) => (
        <>
          {renderItem(item)}
          {isSelected && <CheckIcon className="mc-combobox-check" />}
        </>
      )}
    </ListBoxItem>
  )
  return (
    <ComboBox
      ref={place}
      id={control.id}
      aria-label={props['aria-label']}
      aria-labelledby={props['aria-label'] ? undefined : labelId}
      value={props.value}
      defaultValue={props.defaultValue}
      onChange={(key) =>
        onChange?.(
          key as K | null,
          all.find((item) => itemKey(item) === key),
        )
      }
      inputValue={props.inputValue}
      onInputChange={props.onInputChange}
      defaultFilter={filter ? undefined : () => true}
      menuTrigger={openOn}
      name={props.name}
      isDisabled={disabled}
      // The Field holds the error, so the browser is not told one.
      isInvalid={Boolean(control['aria-invalid'])}
      validationBehavior="aria"
      allowsEmptyCollection
      className={cn('mc-combobox', className)}
    >
      <Input
        ref={ref}
        className="mc-control"
        placeholder={placeholder}
        aria-describedby={control['aria-describedby']}
        // Escape that closes the list goes no further, so a Dialog stays; one
        // that ends an IME composition is the IME's, as in SearchInput.
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return
          if (
            e.key === 'Escape' &&
            e.currentTarget.getAttribute('aria-expanded') === 'true'
          )
            e.preventDefault()
        }}
      />
      <Popover
        ref={raise}
        {...panel({ className: 'mc-combobox-panel' })}
        UNSTABLE_portalContainer={layer ?? undefined}
      >
        <ListBox
          className="mc-combobox-list"
          renderEmptyState={() => (
            <p className="mc-combobox-empty">{emptyLabel}</p>
          )}
        >
          {sections
            ? sections.map((section) => (
                <ListBoxSection key={section.title} id={section.title}>
                  <Header className="mc-combobox-header">
                    {section.title}
                  </Header>
                  {section.items.map(option)}
                </ListBoxSection>
              ))
            : items.map(option)}
        </ListBox>
      </Popover>
      {inDialog && (
        <div ref={setLayer} popover="manual" className="mc-combobox-layer" />
      )}
    </ComboBox>
  )
}
