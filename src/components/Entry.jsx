import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Building2, ChevronRight, UserRound } from 'lucide-react'
import { Brand, Field } from './UI'
import Loading from './Loading'
import { apiOrigin, native, usbReview } from '../platform/runtime'
import { programGrant } from '../lib/handout-link'
import './Entry.css'

const Handout = lazy(() => import('../clinic/PatientProgram'))
/** @type {Array<[string,string,string,import('lucide-react').LucideIcon]>} */
const roles = [
  ['patient', 'Patient', 'Open my exercise plan', UserRound],
  ['clinic', 'Clinic', 'Patients, visits and schedule', Building2],
]

export function Welcome({ choose }) {
  return (
    <main className="entry-screen entry-page">
      <section className="entry-panel">
        <Brand staticMark />
        <h1>Welcome to Kinefold</h1>
        <p>How would you like to continue?</p>
        <div className="entry-choices">
          {roles.map(([role, name, description, Icon]) => (
            <button
              type="button"
              key={role}
              aria-label={name}
              aria-describedby={role + '-hint'}
              onClick={() => choose(role)}
            >
              <span>
                <Icon strokeWidth={1.8} />
              </span>
              <span>
                <strong>{name}</strong>
                <small id={role + '-hint'}>{description}</small>
              </span>
              <ChevronRight size={19} />
            </button>
          ))}
        </div>
      </section>
    </main>
  )
}

export function EntryPage({ children, leave, busy = false, patient = false }) {
  const title = useRef(null)
  useLayoutEffect(() => {
    const el = title.current?.querySelector('h1')
    if (el) {
      el.tabIndex = -1
      el.focus({ preventScroll: true })
    }
  }, [patient])
  return (
    <main className="entry-screen login-page role-login">
      <div className="login-story">
        <Brand staticMark />
        <div>
          <p className="entry-mantra">
            {patient ? (
              <>
                Your care.
                <br />
                One place.
              </>
            ) : (
              <>
                Every visit.
                <br />
                One clear plan.
              </>
            )}
          </p>
          <p>
            {patient
              ? 'Open the plan your physiotherapist shared and follow your exercises at home.'
              : 'From the first assessment to the next follow-up, keep your patients, schedule and clinic in sync.'}
          </p>
        </div>
        <small>{patient ? 'Patient access' : 'Physiotherapy practice management'}</small>
      </div>
      <div className="login-form">
        <section ref={title}>
          <button type="button" className="change-role" onClick={leave} disabled={busy}>
            <ArrowLeft size={17} />
            Change access
          </button>
          {children}
        </section>
      </div>
    </main>
  )
}

export function PatientAccess({ leave }) {
  const [grant, setGrant] = useState('')
  const [error, warn] = useState('')
  function open(e) {
    e.preventDefault()
    const field = e.currentTarget.elements.namedItem('planLink')
    const origin = native
      ? usbReview
        ? apiOrigin
        : import.meta.env.VITE_APP_URL || apiOrigin
      : location.origin
    const token = programGrant(field.value, origin)
    // Do not keep a pasted secret in the form after a rejected attempt.
    field.value = ''
    if (!token) {
      warn('Use the complete private exercise link from this clinic.')
      field.focus()
      return
    }
    warn('')
    setGrant(token)
  }
  if (grant)
    return (
      <Suspense fallback={<Loading label="Opening your exercises" />}>
        <Handout grant={grant} close={() => setGrant('')} />
      </Suspense>
    )
  return (
    <EntryPage patient leave={leave}>
      <form className="entry-form stack" onSubmit={open} autoComplete="off">
        <header>
          <h1>Your exercise plan</h1>
          <p>
            Use the private link from your physiotherapist. You can also open it directly from their
            message.
          </p>
        </header>
        <Field label="Exercise link">
          <input
            name="planLink"
            required
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck="false"
            maxLength={512}
            placeholder="Paste your exercise link"
            onChange={() => warn('')}
          />
        </Field>
        {error && (
          <p className="inline-warning" role="alert">
            {error}
          </p>
        )}
        <button className="button primary">
          Open exercises
          <ArrowRight size={17} />
        </button>
        <small>Need a new link? Ask your clinic to share one. Keep it private.</small>
      </form>
    </EntryPage>
  )
}
