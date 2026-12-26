export const views = ['Front', 'Back', 'Left', 'Right']
export const findings = [
  'Pain',
  'Stiffness',
  'Tingling',
  'Numbness',
  'Restricted motion',
  'Tenderness',
  'Other',
]
export const units = ['°', 'cm', 'mm', 's', 'min', 'kg', 'N', 'reps', '%', 'points', 'm']
export const emptyObservations = { pins: [], measures: [], milestone: '', adherence: null }
export const measureKey = (m) => m.name.trim().toLowerCase().replace(/\s+/g, ' ') + '|' + m.unit
const number = (value) => (value == null || String(value).trim() === '' ? null : Number(value))
export function observationsForSave(draft) {
  const { pins, measures, adherence, milestone } = draft
  const names = new Set()
  const values = measures.map((m) => {
    const key = measureKey(m)
    if (!m.name.trim() || number(m.value) == null)
      throw Error('Enter a name and value for every measurement or remove the empty row.')
    if (names.has(key))
      throw Error('Use distinct measurement names, including the side if relevant.')
    names.add(key)
    return { ...m, name: m.name.trim(), value: number(m.value), goal: number(m.goal) }
  })
  if (pins.some((p) => !p.region.trim())) throw Error('Enter a region for each body marker.')
  if (!pins.length && !values.length && number(adherence) == null && !milestone.trim()) return null
  return {
    pins: pins.map((p) => ({ ...p, score: number(p.score) })),
    measures: values,
    adherence: number(adherence),
    milestone: milestone.trim(),
  }
}
export function observationText(o) {
  if (!o) return ''
  return [
    ...o.pins.map((p) =>
      [p.view + ' · ' + p.region, p.symptom, p.score == null ? '' : p.score + '/10', p.note]
        .filter(Boolean)
        .join(' · '),
    ),
    ...o.measures.map(
      (m) =>
        m.name +
        '  ' +
        m.value +
        ' ' +
        m.unit +
        (m.goal == null ? '' : '  / target ' + m.goal + ' ' + m.unit),
    ),
    o.adherence == null ? '' : 'Reported exercise adherence  ' + o.adherence + '%',
    o.milestone && 'Milestone  ' + o.milestone,
  ]
    .filter(Boolean)
    .join('\n')
}
export function comparisons(before, after) {
  const rows = new Map()
  for (const [index, s] of [before, after].entries()) {
    const add = (key, label, value, unit, goal = null) => {
      if (value == null) return
      if (!rows.has(key)) rows.set(key, { label, unit, values: [null, null], goal: null })
      const row = rows.get(key)
      row.values[index] = value
      if (index === 1) row.goal = goal
    }
    add('pain', 'Pain', s?.pain_score, '/10')
    add('adherence', 'Reported adherence', s?.observations?.adherence, '%')
    for (const m of s?.observations?.measures || [])
      add(measureKey(m), m.name, m.value, m.unit, m.goal)
  }
  return [...rows.values()]
}
