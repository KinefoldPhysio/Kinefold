import { useLayoutEffect, useRef } from 'react'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Brand, Avatar } from '../components/UI'
import { roleNames } from '../lib/roles'

// These groups arrange the same permission-filtered links as Search and More.
/** @type {Array<[string,string[]]>} */
const sections = [
  ['Workspace', ['day', 'calendar', 'patients', 'visits', 'messages']],
  ['Practice', ['payments', 'reports', 'inventory', 'expenses']],
  ['Manage', ['assessments', 'team', 'settings']],
]

export default function Rail({ links, renderLink, member, compact, collapse, active }) {
  const box = useRef(null)
  const glider = useRef(null)
  const toggle = compact ? 'Expand menu' : 'Collapse menu'
  const Icon = compact ? PanelLeftOpen : PanelLeftClose
  useLayoutEffect(() => {
    const rail = box.current
    const link = rail.querySelector('a[aria-current="page"]')
    const marker = glider.current
    if (!link) return
    const place = () => {
      if (!link.offsetHeight) return
      const row = link.getBoundingClientRect()
      const { top, bottom } = rail.getBoundingClientRect()
      const y = row.top - top + rail.scrollTop
      marker.style.height = row.height + 'px'
      marker.style.transform = 'translateY(' + y + 'px)'
      // Only scroll the menu, never the page behind it.
      if (row.top < top || row.bottom > bottom)
        rail.scrollTop = y - (rail.clientHeight - row.height) / 2
    }
    place()
    const obs = new ResizeObserver(place)
    obs.observe(rail)
    obs.observe(link)
    return () => obs.disconnect()
  }, [compact, active])
  return (
    <aside className="pm-rail">
      <div className="rail-brand">
        <Brand />
        <button
          className="icon-button"
          title={toggle}
          aria-label={toggle}
          onClick={() => collapse((v) => !v)}
        >
          <Icon size={18} strokeWidth={1.7} />
        </button>
      </div>
      <nav aria-label="Main menu" ref={box}>
        <span ref={glider} className="rail-selection" aria-hidden="true" />
        {sections.map(([label, paths]) => {
          const entries = paths.map((path) => links.find((l) => l[0] === path)).filter(Boolean)
          return (
            entries.length > 0 && (
              <div key={label} role="group" aria-label={label} className="rail-group">
                <span className="rail-label" aria-hidden="true">
                  {label}
                </span>
                {entries.map(renderLink)}
              </div>
            )
          )
        })}
      </nav>
      <a
        className="pm-account"
        href="#/settings"
        title={member.name}
      >
        <Avatar name={member.name} />
        <span>
          <span className="visually-hidden">Account settings for </span>
          {member.name}
          <small>{roleNames[member.job]}</small>
        </span>
      </a>
    </aside>
  )
}
