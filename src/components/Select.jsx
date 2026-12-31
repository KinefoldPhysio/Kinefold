import { highlightOption, useValueSlide } from './useSelectionMotion'
import './Select.css'
import { Children, Fragment, useCallback, useState } from 'react'
import * as SelectPrimitive from '@radix-ui/react-select'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'

const EMPTY = '__physio_empty__'

export default function Select({
  id = undefined,
  'aria-label': label = undefined,
  'aria-describedby': description = undefined,
  children,
  value = '',
  onChange,
  required = false,
  disabled = false,
  name = undefined,
  shortLabel = undefined,
}) {
  const [container, setContainer] = useState(null)
  const attachTrigger = useCallback((node) => {
    setContainer(node?.closest('dialog') || null)
  }, [])
  const choices =
    /** @type {import('react').ReactElement<import('react').OptionHTMLAttributes<HTMLOptionElement>>[]} */ (
      Children.toArray(children)
    )
  const options = choices.map((child) => ({
    value: String(child.props.value ?? child.props.children),
    label: child.props.children,
    disabled: child.props.disabled,
  }))
  const placeholder = options.find((option) => option.value === '')?.label || 'Please select'
  const items = options.filter((option) => !required || option.value !== '')
  const selectedValue = value === '' || value == null ? (required ? '' : EMPTY) : String(value)
  const slidingLabel = useValueSlide(
    selectedValue,
    options.findIndex((o) => (o.value || EMPTY) === selectedValue),
  )
  return (
    <SelectPrimitive.Root
      value={selectedValue}
      onValueChange={(next) => onChange?.({ target: { value: next === EMPTY ? '' : next } })}
      required={required}
      disabled={disabled || !items.length}
      name={name}
    >
      <SelectPrimitive.Trigger
        ref={attachTrigger}
        id={id}
        aria-label={label}
        aria-describedby={description}
        className="select-trigger"
      >
        <SelectPrimitive.Value ref={slidingLabel} placeholder={placeholder}>{shortLabel}</SelectPrimitive.Value>
        <SelectPrimitive.Icon className="select-chevron">
          <ChevronDown size={17} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal container={container || undefined}>
        <SelectPrimitive.Content
          className="select-content"
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          onCloseAutoFocus={(event) => {
            // On iOS the user may already have focused the next field while the menu closes.
            if (document.activeElement?.matches('input, textarea')) event.preventDefault()
          }}
          onEscapeKeyDown={(event) => event.stopPropagation()}
        >
          <SelectPrimitive.ScrollUpButton className="select-scroll">
            <ChevronUp size={16} />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport
            className="select-viewport"
            data-slide="menu"
            onFocusCapture={highlightOption}
          >
            {items.map((option, index) => (
              <Fragment key={option.value || EMPTY}>
                {index > 0 && <SelectPrimitive.Separator className="select-separator" />}
                <SelectPrimitive.Item
                  className="select-option"
                  value={option.value || EMPTY}
                  disabled={option.disabled}
                >
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className="select-check">
                    <Check size={16} />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              </Fragment>
            ))}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="select-scroll">
            <ChevronDown size={16} />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}
