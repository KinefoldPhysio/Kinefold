import { calendarTime, ampm, timeOf } from '../../src/lib/schedule.js'
import { dateKey, formatDate } from '../../src/lib/dates.js'
import type { Booking, Member, Patient, Row, Intake } from './types.ts'
export const shortDate = (s: string) => formatDate(s, { month: 'short', year: 'numeric' })
export const when = (s: string, zone: string) =>
  shortDate(dateKey(s, zone)) + ', ' + ampm(timeOf(s, zone))
export const join = (...v: unknown[]) =>
  v.filter((a) => a !== '' && a != null && a !== false).join(', ')
export const isClinician = (p?: Patient, m?: Member) =>
  Boolean(p && m && m.job !== 'secretary' && (m.id === p.practitioner || m.id === p.cover))
export const matches = (p: Patient, text: string) => {
  const key = text.trim().toLowerCase()
  const digits = key.replace(/\D/g, '')
  return (
    !key ||
    p.name.toLowerCase().includes(key) ||
    (!!digits && p.phone?.replace(/\D/g, '').includes(digits)) ||
    !!p.condition?.toLowerCase().includes(key)
  )
}
export const eventColors: Record<string, [string, string, string, string]> = {
  pending: ['#dceafa', '#1c477e', '#20354d', '#c9e2ff'],
  confirmed: ['#c4d8ff', '#163d7e', '#233e6b', '#d4e6ff'],
  completed: ['#ccebdc', '#165442', '#173e34', '#bff8dd'],
  arrived: ['#e5dcfa', '#4d3475', '#413257', '#e7d8ff'],
  blocked: ['#e7eaef', '#435163', '#32373e', '#e0e6ee'],
  cancelled: ['#f4dfe4', '#733543', '#4a282e', '#ffd4de'],
  no_show: ['#f4dfe4', '#733543', '#4a282e', '#ffd4de'],
  google: ['#ceeff3', '#174c57', '#204148', '#c3f3fa'],
}
export function tone(status: string, dark: boolean) {
  const t = eventColors[status] || eventColors.blocked
  return { bg: t[dark ? 2 : 0], fg: t[dark ? 3 : 1] }
}
export function appointmentDraft(
  item: Booking | undefined,
  p: Patient | undefined,
  me: Member,
  team: Member[],
  zone: string,
  day?: string,
  time?: string,
) {
  return {
    ...(item
      ? calendarTime(item, zone)
      : { day: day || dateKey(new Date(), zone), time: time || '09:00', duration: 60 }),
    practitioner:
      item?.practitioner ||
      ([p?.practitioner, p?.cover].includes(me.id) ? me.id : p?.practitioner) ||
      (me.job === 'secretary'
        ? team.find((t) => t.job !== 'secretary' && !t.suspended)?.id
        : me.id) ||
      '',
    patient_id: item?.patient_id || p?.id || null,
    service: item?.service || 'Physiotherapy',
    status: item?.status || 'pending',
    room_id: item?.room_id || null,
    repeat: 1,
    interval: 1,
  }
}
export function bookingBody(f: Row, item?: Booking) {
  const { day, time, practitioner, service, status, room_id, patient_id } = f
  const duration = Number(f.duration)
  if (!Number.isInteger(duration) || duration < 5 || duration > 480)
    throw Error('Set the duration between 5 and 480 minutes.')
  if (!service.trim() || !practitioner) throw Error('Choose a practitioner and name the service.')
  if (!patient_id && !['blocked', 'cancelled'].includes(status))
    throw Error('Select a patient for this visit.')
  const common = { practitioner, day, time, service: service.trim(), status, room_id, duration }
  if (item) return { ...common, version: item.version }
  const repeat = Number(f.repeat),
    interval = Number(f.interval)
  if (
    !Number.isInteger(repeat) ||
    repeat < 1 ||
    repeat > 52 ||
    !Number.isInteger(interval) ||
    interval < 1 ||
    interval > 4
  )
    throw Error('Choose 1 to 52 visits, every 1 to 4 weeks.')
  return { ...common, patient_id, repeat, interval }
}
export function intakeBody(intake: Intake) {
  const answers = { ...intake.answers }
  for (const q of intake.tabs.flatMap((t) => t.questions)) {
    const a = answers[q.id]
    if (a == null || (typeof a === 'string' && !a.trim())) {
      if (q.required) throw Error('Answer the required question “' + q.label + '”')
      delete answers[q.id]
    } else if (q.type === 'number') {
      if (!Number.isFinite(Number(a))) throw Error('Enter a number for “' + q.label + '”')
      answers[q.id] = Number(a)
    }
  }
  return { ...intake, answers }
}
export function safeWebLink(value: string, api: string, allowedOrigin?: string) {
  const url = new URL(value)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    ![api, allowedOrigin].includes(url.origin)
  )
    throw Error('The link is unavailable. Check the clinic address.')
  return url.href
}

export const monthName = (day: string) =>
  formatDate(day, { day: undefined, month: 'long', year: 'numeric' })

export function tabSwipeOutcome(
  index: number,
  length: number,
  dx: number,
  dy: number,
  isRTL = false,
): { kind: 'none' } | { kind: 'tab'; index: number } | { kind: 'page'; delta: 1 | -1 } {
  if (index < 0 || length <= 0 || Math.abs(dx) < 28 || Math.abs(dx) < Math.abs(dy) * 1.2)
    return { kind: 'none' }
  const delta: 1 | -1 = dx < 0 !== isRTL ? 1 : -1
  const target = index + delta
  if (target >= 0 && target < length) return { kind: 'tab', index: target }
  return { kind: 'page', delta }
}

export { fitDrawnCircle } from '../../src/lib/markings.js'
