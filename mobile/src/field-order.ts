import React, {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from 'react'
import { Keyboard, TextInput } from 'react-native'

type Input = React.ComponentRef<typeof TextInput>
// Native document order follows the form even when a section is inserted later.
export function createForm() {
  const inputs = new Set<Input>()
  const observers = new Set<() => void>()
  let ordered: Input[] = []
  let queued = false
  function refresh() {
    if (queued) return
    queued = true
    queueMicrotask(() => {
      queued = false
      ordered = Array.from(inputs).sort((a, b) => {
        const pos = a.compareDocumentPosition?.(b) || 0
        return pos & 4 ? -1 : pos & 2 ? 1 : 0
      })
      for (const notify of observers) notify()
    })
  }
  return {
    register(field: Input) {
      inputs.add(field)
      refresh()
      return () => {
        inputs.delete(field)
        refresh()
      }
    },
    subscribe(notify: () => void) {
      observers.add(notify)
      return () => {
        observers.delete(notify)
      }
    },
    next(field: Input | null) {
      if (!field || !inputs.has(field)) return null
      const i = ordered.indexOf(field)
      return i === -1 ? null : (ordered.slice(i + 1).find((x) => inputs.has(x)) ?? null)
    },
  }
}
export const Context = createContext<ReturnType<typeof createForm> | null>(null)
const skip = () => () => {}
export function useFormField(enabled: boolean) {
  const ref = useRef<Input>(null)
  const form = useContext(Context)
  useLayoutEffect(() => {
    if (enabled && ref.current) return form?.register(ref.current)
  }, [enabled, form])
  const hasNext = useSyncExternalStore(form?.subscribe ?? skip, () => !!form?.next(ref.current))
  function advance() {
    const next = form?.next(ref.current)
    if (next) {
      next.focus()
      return true
    }
    Keyboard.dismiss()
    return false
  }
  return { ref, hasNext, advance }
}
