import './DisclosurePanel.css'

/** Keeps panel geometry stable and lets CSS animate a user-triggered disclosure. */
export default function DisclosurePanel({ open, id = undefined, className = '', children }) {
  return (
    <div
      id={id}
      className="disclosure-panel"
      data-open={open ? 'true' : 'false'}
      aria-hidden={!open}
      inert={!open}
    >
      <div className={`disclosure-panel-inner${className ? ` ${className}` : ''}`}>{children}</div>
    </div>
  )
}
