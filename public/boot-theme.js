// Match preferences.js before first paint, even while the app bundle is in flight.
try {
  const mode = localStorage.getItem('physio-clinic-theme')
  const dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
} catch {
  // Storage may be disabled. The default theme is light.
}
