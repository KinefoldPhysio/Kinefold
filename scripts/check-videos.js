// Explicit maintainer command. Only public library IDs are queried, never
// clinician-entered links, exercise plans, accounts or other clinic data.
import { writeFile, mkdir } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { watchLink } from '../src/lib/prescriptions.js'
import { videos } from '../src/lib/library-videos.js'
import { library } from '../src/lib/movements.js'

const file = 'artifacts/video-check.json'
await mkdir('artifacts', { recursive: true })
const codes = library.map((m) => videos[m.id]?.id)
if (
  codes.some((code) => typeof code !== 'string' || !watchLink(code)) ||
  new Set(codes).size !== library.length
)
  throw Error('Expected one distinct, valid public video ID per movement.')
const report = {}
for (const id of codes) {
  const endpoint = new URL('https://www.youtube.com/oembed')
  endpoint.searchParams.set('url', watchLink(id))
  endpoint.searchParams.set('format', 'json')
  try {
    const response = await fetch(endpoint, {
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
    if (response.status === 429) {
      console.warn('YouTube requested a pause. Try again later.')
      process.exitCode = 1
      break
    }
    const meta = response.ok ? await response.json() : null
    report[id] = {
      status: response.status,
      available: !!(meta?.author_name && meta?.title && meta.type === 'video'),
      channel: meta?.author_name,
      title: meta?.title,
      checked: new Date().toISOString(),
    }
  } catch {
    report[id] = { available: false, status: 'unreachable' }
  }
  await writeFile(file, JSON.stringify(report, null, 2) + '\n')
  await delay(525)
}
const incomplete = codes.filter((id) => !report[id]?.available)
const changed = Object.values(videos).filter(
  ({ id, channel }) => report[id]?.available && report[id].channel !== channel,
)
console.log(
  'Public videos',
  Object.keys(report).length,
  'of',
  codes.length,
  'Unavailable or unchecked',
  incomplete.length,
  'Channel changes',
  changed.length,
)
if (incomplete.length) {
  console.warn(incomplete.join(' '))
  process.exitCode = 1
}
if (changed.length) {
  console.warn('Review these channels', changed.map((entry) => entry.id).join(' '))
  process.exitCode = 1
}
