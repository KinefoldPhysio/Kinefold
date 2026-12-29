import { cloneElement, useId, useLayoutEffect, useRef } from 'react'
import { ChevronLeft, FileText, X } from 'lucide-react'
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
  mobilePage = false,
  canDismiss = null,
}) {
  const leaving = useRef(null)
  const ref = useRef(null)
  const titleId = useId()
  function dismiss(action) {
    if (leaving.current || (canDismiss && !canDismiss())) return
    const panel = ref.current
    if (!panel?.animate || !matchMedia('(max-width:760px) and (prefers-reduced-motion:no-preference)').matches) {
      action()
      return
    }
    const exit = panel.animate(
      [{transform: getComputedStyle(panel).transform}, {transform: mobilePage ? 'translateX(100%)' : 'translateY(100%)'}],
      {duration: mobilePage ? 235 : 195, easing:'cubic-bezier(.4,0,.8,.3)'}
    )
    leaving.current = exit
    panel.setAttribute('data-leaving','')
    exit.finished.then(() => {
      if (leaving.current !== exit) return
      leaving.current = null
      panel.removeAttribute('data-leaving')
      action()
    }, () => {})
  }
  useLayoutEffect(() => {
    const previous = document.activeElement
    const dialog = ref.current
    dialog.showModal()
    if (focusField) dialog.querySelector('input, [role="combobox"], textarea')?.focus()
    return () => {
      leaving.current?.cancel()
      leaving.current = null
      dialog.close()
      if(previous instanceof HTMLElement)previous.focus({preventScroll:true})
    }
  }, [focusField])
  return (
    <dialog
      ref={ref}
      data-mobile-page={mobilePage || undefined}
      className={`dialog ${wide ? 'dialog-wide' : ''} ${className}`}
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        dismiss(onBack)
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
            dismiss(onClose)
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
        <IconButton label="Close" onClick={() => dismiss(onClose)}>
          {mobilePage && <ChevronLeft className="mobile-back" size={23} />}
          <X size={20} />
        </IconButton>
      </div>
      {children}
    </dialog>
  )
}
