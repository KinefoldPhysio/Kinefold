import './Loading.css'

export function BootScreen() {
  return (
    <div role="status" aria-label="Opening Kinefold" className="boot-wait">
      <div className="boot-lockup">
        <img src="/app-icon.svg" alt="" width="56" height="56" />
        <span className="boot-name">Kinefold</span>
        <span className="brand-loader" aria-hidden="true"><i /></span>
      </div>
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
      <span className="load-lockup" aria-hidden="true">
        <img src="/app-icon.svg" alt="" width="40" height="40" />
        <span className="brand-loader"><i /></span>
      </span>
      <span className="load-label">{label}</span>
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
