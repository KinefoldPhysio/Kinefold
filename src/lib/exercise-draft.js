export const blankExercise = { name: '', amount: '', frequency: '', resistance: '', cue: '' }
export function fillExercise(fields, apply, entry) {
  const changing = Boolean(fields.name && fields.name !== entry.name)
  if (
    (changing || (fields.cue && fields.cue !== entry.cue)) &&
    !window.confirm(
      changing
        ? 'Replace this draft exercise and clear its dose and resistance?'
        : 'Replace your draft instructions with the library wording?',
    )
  )
    return
  apply({
    ...fields,
    ...(changing ? { amount: '', frequency: '', resistance: '' } : {}),
    name: entry.name,
    cue: entry.cue,
  })
  return true
}
