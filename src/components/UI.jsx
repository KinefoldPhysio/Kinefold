import { cloneElement, useId, useLayoutEffect, useRef } from 'react'
import { FileText, X } from 'lucide-react'
import { initials } from '../lib/dates'

export function Brand({staticMark=false}) {
  const mark=<><img src="/app-icon.svg" width="34" height="34" alt=""/><span>Kinefold</span></>
  return staticMark?<span className="brand">{mark}</span>:<a className="brand" href="#/day" aria-label="Kinefold, My Day">{mark}</a>
}
export function IconButton({ label, children, ...props }) {
  return (
    <button type="button" className="icon-button" aria-label={label} title={label} {...props}>
      {children}
    </button>
  )
}
export function Empty({ icon: Icon = FileText, title, children = null, action = null }) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon size={27} />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  )
}
export function Avatar({ name, index = 0, large = false }) {
  return (
    <span aria-hidden="true" className={`avatar tone-${index % 4} ${large ? 'large' : ''}`}>{initials(name)}</span>
  )
}
export function Field({ label, children, wide = false, hint = null, action = null }) {
  const id = useId()
  return (
    <div className={`field ${wide ? 'wide' : ''}`}>
      {action ? (
        <div className="field-label-row">
          <label htmlFor={id}>{label}</label>
          {action}
        </div>
      ) : (
        <label htmlFor={id}>{label}</label>
      )}
      {cloneElement(children, { id, ...(hint ? { 'aria-describedby': `${id}-hint` } : {}) })}
      {hint && (
        <small id={`${id}-hint`} className="field-hint">
          {hint}
        </small>
      )}
    </div>
  )
}
export function Dialog({
  title,
  subtitle = null,
  onClose,
  children,
  wide = false,
  className = '',
  focusField = true,
  onBack = onClose,
}) {
  const ref = useRef(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const previous = document.activeElement
    const dialog = ref.current
    dialog.showModal()
    if (focusField) dialog.querySelector('input, [role="combobox"], textarea')?.focus()
    return () => {
      dialog.close()
      if(previous instanceof HTMLElement)previous.focus()
    }
  }, [focusField])
  return (
    <dialog
      ref={ref}
      className={`dialog ${wide ? 'dialog-wide' : ''} ${className}`}
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onBack()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const box = event.currentTarget.getBoundingClientRect()
          if (
            event.clientX < box.left ||
            event.clientX > box.right ||
            event.clientY < box.top ||
            event.clientY > box.bottom
          )
            onClose()
        }
      }}
      aria-labelledby={titleId}
      aria-modal="true"
    >
      <div className="dialog-header">
        <div>
          <h2 id={titleId}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <IconButton label="Close" onClick={onClose}>
          <X size={20} />
        </IconButton>
      </div>
      {children}
    </dialog>
  )
}
