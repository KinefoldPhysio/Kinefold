export function BootScreen() {
  return (
    <div role="status" aria-label="Opening Physio Manager" className="boot-wait">
      <img src="/app-icon.svg" alt="" width="48" height="48" />
    </div>
  )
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
      <span aria-hidden="true" className="load-ring" />
      {label}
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
  return <span role="status" className="refresh-indicator" aria-label={label} />
}
