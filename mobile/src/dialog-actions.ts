export interface DialogSpec {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string | null
  destructive?: boolean
  onConfirm?: () => void
  onCancel?: () => void
}

// A dialog may only be accepted once and only by the active host.
// A second request must never change the meaning of a button under a finger.
export type Prompt = DialogSpec & { resolve: (approved: boolean) => boolean }
let host: ((prompt: Prompt) => void) | undefined
let active: Prompt | undefined

export function attachDialogHost(display: (prompt: Prompt) => void) {
  host = display
  return () => {
    if (host !== display) return
    host = undefined
    active = undefined
  }
}

export function openDialog(spec: DialogSpec) {
  const display = host
  if (!display || active) return false
  const prompt: Prompt = {
    ...spec,
    resolve(approved) {
      if (active !== prompt || host !== display) return false
      active = undefined
      const action = approved ? spec.onConfirm : spec.onCancel
      action?.()
      return true
    },
  }
  active = prompt
  display(prompt)
  return true
}
