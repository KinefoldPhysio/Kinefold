import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  ArrowDownAZ,
  ChevronDown,
  BookOpen,
  ChevronRight,
  CirclePlay,
  Search,
  X,
} from 'lucide-react'
import { Dialog } from './UI'
import Select from './Select'
import { library, lookupExercises, regions, focusGroups } from '../lib/movements'
import ExerciseVideo from './ExerciseVideo'
import { videoFor } from '../lib/library-videos'
import DisclosurePanel from './DisclosurePanel'
import './Exercises.css'
import Figure from './Figure'
import {exerciseRegions} from '../lib/exercise-regions'

const sections = regions.map((region) => ({
  region,
  groups: Object.keys(focusGroups).filter((group) =>
    library.some((m) => m.area === region && m.focus === group),
  ),
}))
export function Browser({ chooseEntry = null, close, selection = null }) {
  const [scope, setScope] = useState(selection)
  const [query, setQuery] = useState('')
  const [area, filter] = useState('')
  const [alphabetical, sort] = useState(false)
  const [expanded, expand] = useState('')
  const [touchLayout] = useState(() => matchMedia('(pointer: coarse), (max-width: 620px)').matches)
  const [item, show] = useState(null)
  const list = useRef(null),
    back = useRef(null),
    last = useRef(null)
  const results = lookupExercises(query, area).filter(
    (entry) => !scope || scope.entries.includes(entry),
  )
  const matches = new Map()
  for (const entry of results) {
    if (!matches.has(entry.focus)) matches.set(entry.focus, [])
    matches.get(entry.focus).push(entry)
  }
  const searching = Boolean(scope) || query.trim().length > 0
  const overview = !area && !alphabetical && !searching
  const renderEntry = (entry) => (
    <button
      key={entry.name}
      className="library-row"
      type="button"
      aria-label={entry.name}
      onClick={(e) => {
        last.current = e.currentTarget
        show(entry)
      }}
    >
      <span>
        <strong>{entry.name}</strong>
        {alphabetical && <small>{entry.focus}</small>}
      </span>
      <CirclePlay size={18} aria-hidden="true" />
    </button>
  )
  function goBack() {
    if (item) show(null)
    else if (expanded && !searching && !alphabetical) expand('')
    else if(area && !searching && !alphabetical)filter('')
    else close()
  }
  useLayoutEffect(() => {
    if (item) back.current?.focus({ preventScroll: true })
    else if (last.current) last.current.focus({ preventScroll: true })
  }, [item])
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0
  }, [query, area, alphabetical, scope])
  function clear() {
    expand('')
    setQuery('')
    filter('')
  }
  return createPortal(
    <Dialog
      focusField={!touchLayout && !scope}
      onBack={goBack}
      title={scope?.label || 'Exercise library'}
      onClose={close}
      className="library-dialog"
    >
      <div className="library-shelf" hidden={Boolean(item)}>
        <div className="library-controls">
          <label className="library-search">
            <Search size={18} />
            <input
              aria-label="Search exercises"
              type="search"
              placeholder="Exercise, muscle or equipment"
              value={query}
              maxLength={70}
              autoComplete="off"
              onChange={(e) => {
                expand('')
                setQuery(e.target.value)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  list.current?.querySelector('button')?.focus()
                }
              }}
            />
          </label>
          {!scope && (
            <div className="library-filters">
              <div>
                <label htmlFor="library-region" className="library-sr">
                  Body region
                </label>
                <Select
                  id="library-region"
                  value={area}
                  onChange={(e) => {
                    expand('')
                    filter(e.target.value)
                  }}
                >
                  <option value="">All regions</option>
                  {regions.map((r) => (
                    <option value={r} key={r}>
                      {r}
                    </option>
                  ))}
                </Select>
              </div>
              <button
                className="library-sort"
                type="button"
                aria-pressed={alphabetical}
                aria-label="Alphabetical list"
                onClick={() => {
                  expand('')
                  sort(!alphabetical)
                }}
              >
                <ArrowDownAZ size={17} /> A–Z
              </button>
            </div>
          )}
          <div className="library-count">
            <span role="status">
              {results.length} {results.length === 1 ? 'exercise' : 'exercises'}
            </span>
            {scope && !query ? (
              <button type="button" onClick={() => setScope(null)}>
                All exercises <ChevronRight size={15} />
              </button>
            ) : area || query ? (
              <button type="button" onClick={clear}>
                <X size={13} />
                Reset
              </button>
            ) : (
              <span>{overview ? regions.length + ' regions' : alphabetical ? 'All with demos' : matches.size + ' groups'}</span>
            )}
          </div>
        </div>
        <div className="library-rows" ref={list}>
          {overview ? <div className="region-shelf">
              {exerciseRegions.map(({name,count,view,box,points})=>(
                <button type="button" key={name} onClick={()=>filter(name)}>
                  <svg viewBox={box} aria-hidden="true">
                    <Figure view={view} labels={false}/>
                    {points.map(([x,y])=><g key={x}>
                      <circle cx={x} cy={y} r="18" fill="#169b78" opacity=".23"/>
                      <circle cx={x} cy={y} r="9" fill="#087361" stroke="white" strokeWidth="2"/>
                    </g>)}
                  </svg>
                  <strong>{name}</strong><small>{count} exercises</small>
                </button>
              ))}
            </div> : alphabetical || scope
            ? results.map(renderEntry)
            : sections.map(({ region, groups }) => {
                const visible = groups.filter((g) => matches.has(g))
                if (!visible.length) return null
                return (
                  <section className="exercise-region" key={region}>
                    <h3>{region}</h3>
                    {visible.map((group) => {
                      const entries = matches.get(group)
                      const open = searching || expanded === group
                      const index = Object.keys(focusGroups).indexOf(group)
                      return (
                        <div className="exercise-group" key={group}>
                          {searching ? (
                            <h4>{group}</h4>
                          ) : (
                            <button
                              type="button"
                              className="exercise-toggle"
                              aria-expanded={open}
                              aria-controls={'focus-' + index}
                              onClick={(event) => {
                                const node = event.currentTarget
                                expand(open ? '' : group)
                                if (!open)
                                  requestAnimationFrame(() => {
                                    const section = node.parentElement
                                    if (!section || !list.current) return
                                    section.scrollIntoView({
                                      block:
                                        section.offsetHeight > list.current.clientHeight
                                          ? 'start'
                                          : 'nearest',
                                      behavior: matchMedia('(prefers-reduced-motion: reduce)')
                                        .matches
                                        ? 'instant'
                                        : 'smooth',
                                    })
                                  })
                              }}
                            >
                              {group}
                              <span>{entries.length}</span>
                              <ChevronDown size={17} />
                            </button>
                          )}
                          <DisclosurePanel id={'focus-' + index} open={open} className="exercise-options">
                            {entries.map(renderEntry)}
                          </DisclosurePanel>
                        </div>
                      )
                    })}
                  </section>
                )
              })}
          {!results.length && (
            <div className="library-none">
              <BookOpen size={22} />
              <strong>No matching exercises</strong>
              <p>
                Try a shorter term or reset your filters. You can also enter a custom exercise in
                the session.
              </p>
            </div>
          )}
        </div>
      </div>
      {item && (
        <>
          <div className="library-preview" key={item.name}>
            <button
              className="demo-toggle"
              ref={back}
              type="button"
              onClick={() => show(null)}
            >
              <ArrowLeft size={16} />
              Back to results
            </button>
            <small>
              {item.area}, {item.focus}
            </small>
            <h3>{item.name}</h3>
            <p className="library-cue">{item.cue}</p>
            <ExerciseVideo reference={item.id} video={videoFor(item.id)?.id} />
            {chooseEntry && <p>Review the demo before including it in a patient’s plan.</p>}
          </div>
          {chooseEntry && (
            <div className="library-apply">
              <button type="button" className="button primary" onClick={() => chooseEntry(item)}>
                Use this exercise
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </Dialog>,
    document.body,
  )
}
