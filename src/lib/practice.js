import { observationText } from './recovery.js'
import { addDays, formatDate } from './dates.js'
import { patientProgress } from './patient-progress.js'
import { usd, paymentSummary, paymentLabel } from './revenue.js'

export const dayLabel = (day) => formatDate(day, { month: 'short', year: 'numeric' })
export const clinicalFields = [
  ['Symptoms', 'symptoms'],
  ['Assessment', 'assessment'],
  ['MSK ultrasound', 'msk_ultrasound'],
  ['Treatment', 'treatment'],
  ['Pain management', 'pain_management'],
  ['Response', 'progress'],
  ['Next steps', 'plan'],
]
export const exercisePrefix = 'Home exercise • '
export function exercises(plan) {
  return (plan || '')
    .split(/\r?\n/)
    .filter((line) => line.startsWith(exercisePrefix))
    .map((line) => line.slice(exercisePrefix.length).trim())
    .filter(Boolean)
}
export function exerciseLine({ name, amount, frequency, resistance = '', cue }) {
  const parts = [name, amount, frequency, resistance, cue].map((p) => p.trim().replace(/\s+/g, ' '))
  if (!parts[0] || !parts[1] || !parts[2]) return ''
  return exercisePrefix + parts.filter(Boolean).join(' · ')
}
export function previousVisit(sessions, draft) {
  if (!draft.patient_id || !draft.session_date) return null
  return (
    patientProgress(
      sessions.filter(
        (s) =>
          s.patient_id === draft.patient_id &&
          s.id !== draft.id &&
          (s.session_date < draft.session_date ||
            (s.session_date === draft.session_date &&
              (!draft.id || s.created_at < draft.created_at))),
      ),
    ).chronological.at(-1) ?? null
  )
}
export function worklist(patients, sessions, tasks, today, gap) {
  const people = new Map(patients.map((p) => [p.id, p]))
  const last = new Map()
  const notes = [],
    balances = []
  for (const visit of patientProgress(sessions).chronological) {
    const patient = people.get(visit.patient_id)
    if (!patient || visit.session_date > today) continue
    last.set(patient.id, visit)
    const missing = [
      ['Assessment', 'assessment'],
      ['Response', 'progress'],
      ['Plan', 'plan'],
    ]
      .filter(([, key]) => !visit[key]?.trim())
      .map(([label]) => label)
    if (missing.length && !patient.archived)
      notes.push({
        id: visit.id,
        patient,
        visit,
        day: visit.session_date,
        detail: missing.join(', '),
      })
    if (visit.amount_cents > 0 && visit.payment_received !== true)
      balances.push({
        id: visit.id,
        patient,
        visit,
        day: visit.session_date,
        detail: paymentLabel(visit),
      })
  }
  const cutoff = addDays(today, -gap)
  const quiet = patients
    .filter((p) => !p.archived && last.has(p.id) && last.get(p.id).session_date <= cutoff)
    .map((patient) => {
      const visit = last.get(patient.id)
      return {
        id: patient.id,
        patient,
        day: visit.session_date,
        visit,
        detail: visit.plan || 'No plan recorded',
      }
    })
    .sort((a, b) => a.day.localeCompare(b.day))
  const due = tasks
    .filter((t) => !t.completed && t.due_on <= today)
    .map((task) => ({
      id: task.id,
      day: task.due_on,
      patient: people.get(task.patient_id),
      detail: task.title,
      task,
    }))
    .sort((a, b) => a.day.localeCompare(b.day))
  return { due, quiet, notes: notes.reverse(), balances }
}
export function paymentLines(records) {
  const totals = paymentSummary(records)
  const priced = records.filter((s) => s.amount_cents != null)
  if (!priced.length) return []
  return [
    ['Total recorded', usd(totals.received + totals.pendingTotal)],
    ['Received', usd(totals.received)],
    ['Awaiting confirmation', usd(totals.pendingTotal)],
    ...priced.map((s) => [dayLabel(s.session_date), usd(s.amount_cents) + ' · ' + paymentLabel(s)]),
  ]
}
export function progressLines(patient, records) {
  const progress = patientProgress(records)
  const first = progress.baseline,
    latest = progress.latest
  return [
    ['Diagnosis', patient.condition],
    ['Goals', patient.goals],
    ['Visits', String(records.length)],
    ...(first
      ? [
          [
            'Pain scores',
            [first, ...(first === latest ? [] : [latest])]
              .map((s) => dayLabel(s.session_date) + ' · ' + s.pain_score + '/10')
              .join(' → '),
          ],
        ]
      : []),
    ...progress.chronological.flatMap((s, index) => [
      ['Visit ' + (index + 1), dayLabel(s.session_date)],
      ['Findings', observationText(s.observations)],
      ...clinicalFields.map(([label, key]) => [label, s[key]]),
    ]),
  ].filter(([, value]) => value?.trim())
}
export function reorderLines(items) {
  const sorted = items
    .filter((item) => item.reorder)
    .sort(
      (a, b) => (a.supplier || '').localeCompare(b.supplier || '') || a.name.localeCompare(b.name),
    )
  return sorted.map((i) => [
    i.supplier || 'Supplier unspecified',
    [
      i.name,
      i.lot && 'Lot ' + i.lot,
      i.quantity + ' ' + i.unit + ' left',
      'Reorder level ' + i.reorder_at,
      i.location,
    ]
      .filter(Boolean)
      .join(' · '),
  ])
}

const cleanName = (value) =>
  (value || '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
const digits = (value) => (value || '').replace(/\D/g, '')
// Show extra context only where names alone cannot distinguish two charts.
export function chartLabels(patients) {
  const counts = new Map()
  for (const p of patients) {
    const name = cleanName(p.name)
    counts.set(name, (counts.get(name) || 0) + 1)
  }
  return new Map(
    patients.map((p) => {
      const label =
        counts.get(cleanName(p.name)) > 1
          ? [
              p.name,
              p.age != null && p.age !== '' && 'Age ' + p.age,
              p.phone && 'Phone ending ' + digits(p.phone).slice(-4),
              'File ' + p.id.slice(-6),
            ]
              .filter(Boolean)
              .join(' · ')
          : p.name
      return [p.id, label]
    }),
  )
}
export function possibleDuplicates(draft, patients) {
  const name = cleanName(draft.name),
    phone = digits(draft.phone)
  if (name.length < 3 && phone.length < 7) return []
  return patients.filter(
    (p) =>
      p.id !== draft.id &&
      ((name.length >= 3 && name === cleanName(p.name)) ||
        (phone.length >= 7 && digits(p.phone) === phone)),
  )
}
export function patientMatcher(search) {
  const query = cleanName(search)
  const phone = /^[+()0-9\s.-]+$/.test(search) && digits(search)
  return (p) =>
    !search.trim() ||
    (Boolean(phone) && digits(p.phone).includes(phone)) ||
    (Boolean(query) &&
      cleanName([p.name, p.phone, p.condition, p.referred_by].join(' ')).includes(query))
}
export function directoryRows(patients, sessions, search, archived, sort) {
  const visits = new Map()
  for (const session of sessions) {
    const { patient_id: id } = session
    if (!visits.has(id)) visits.set(id, [])
    visits.get(id).push(session)
  }
  const matches = patientMatcher(search)
  return patients
    .filter((person) => Boolean(person.archived) === archived && matches(person))
    .map((person) => {
      const records = patientProgress(visits.get(person.id) || []).chronological.reverse()
      const lastVisit = person.last_visit ?? records[0]?.session_date
      return { person, records, lastVisit, pending: person.pending_cents ?? paymentSummary(records).pendingTotal }
    })
    .filter((row) =>
      sort === 'new' ? !row.lastVisit : sort === 'pending' ? row.pending > 0 : true,
    )
    .sort((a, b) => {
      const recent =
        sort === 'latest'
          ? (b.lastVisit || '').localeCompare(a.lastVisit || '')
          : 0
      return (
        recent ||
        (sort === 'pending' ? b.pending - a.pending : 0) ||
        a.person.name.localeCompare(b.person.name)
      )
    })
}
