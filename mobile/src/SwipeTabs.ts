import { useLayoutEffect } from 'react'

// Android bubbles responder capture through the React parents of a native modal.
let modalCount = 0
export const overlayOwnsGesture = () => modalCount > 0
export function useModalGestures(open: boolean) {
  useLayoutEffect(() => {
    if (!open) return
    modalCount++
    return () => { modalCount-- }
  },[open])
}
import { createContext, useContext, useMemo, useEffect } from 'react'
import { PanResponder, I18nManager } from 'react-native'
import { buzz } from './palette'
import { tabSwipeOutcome } from './logic'
export type PagerControl = {
  setEnabled: (enabled: boolean) => void
  stepPage: (delta: 1 | -1) => void
}
export const PagerTouch = createContext<PagerControl>({
  setEnabled: () => {},
  stepPage: () => {},
})
export function useTabSwipe(index: number, keys: string[], onChange: (s: string) => void) {
  const pager = useContext(PagerTouch)
  useEffect(() => () => pager.setEnabled(true), [pager])
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) =>
          !overlayOwnsGesture() && Math.abs(g.dx) > 9 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
        onPanResponderRelease: (_, g) => {
          pager.setEnabled(true)
          const outcome = tabSwipeOutcome(index, keys.length, g.dx, g.dy, I18nManager.isRTL)
          if (outcome.kind === 'tab') {
            buzz()
            onChange(keys[outcome.index])
          } else if (outcome.kind === 'page') {
            pager.stepPage(outcome.delta)
          }
        },
        onPanResponderTerminate: () => pager.setEnabled(true),
      }),
    [index, keys, onChange, pager],
  )
  return {
    ...responder.panHandlers,
    onTouchStart: () => pager.setEnabled(false),
    onTouchEnd: () => pager.setEnabled(true),
    onTouchCancel: () => pager.setEnabled(true),
  }
}
