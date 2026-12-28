// The pasted URL is never navigated to or fetched. Accept the original
// single-purpose capability only when it belongs to this Kinefold deployment.
export function programGrant(text, expectedOrigin) {
  const raw = text.trim()
  if (!expectedOrigin || raw.length > 512 || /\s/.test(raw)) return ''
  try {
    const url = new URL(raw)
    if (url.origin !== expectedOrigin || raw !== expectedOrigin + '/home-exercises' + url.hash)
      return ''
    return /^#[\w-]{43}$/.test(url.hash) ? url.hash.slice(1) : ''
  } catch {
    return ''
  }
}
