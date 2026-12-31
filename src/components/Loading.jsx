import './Loading.css'

// Keep one animated image outside React while successive Suspense boundaries resolve.
export function BootScreen() {
  return <span hidden data-boot-pending="" />
}

export function LoadingValue() {
  return (
    <span className="loading-value" aria-hidden="true">
      &ndash;
    </span>
  )
}

export default function Loading({ compact = false, label = 'Loading' }) {
  return (
    <div
      className={compact ? 'load-status compact' : 'load-status'}
      role="status"
      aria-label={label}
    >
      <img src="/kinefold-flow.svg" width={compact ? 24 : 34} height={compact ? 24 : 34} alt="" />
    </div>
  )
}

export function PageLoading({ route }) {
  if (route.startsWith('/settings')) return <Loading label="Loading settings" />
  if (route.startsWith('/dashboard/')) return <Loading label="Opening clinic tools" />
  if (route.startsWith('/dashboard')) return <Loading label="Loading dashboard" />
  if (route === '/patients/new' || route.endsWith('/edit'))
    return <Loading label="Opening patient form" />
  if (route.startsWith('/patients/')) return <Loading label="Loading patient profile" />
  if (route === '/patients') return <Loading label="Loading patients" />
  if (route === '/sessions') return <Loading label="Loading sessions" />
  return <Loading label="Loading calendar" />
}

export function RefreshIndicator({ label = 'Refreshing records' }) {
  return <span role="status" className="visually-hidden" aria-label={label} />
}
