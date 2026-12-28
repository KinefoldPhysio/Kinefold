import { useLayoutEffect, useRef } from 'react'
import './PageMotion.css'

// Inside Suspense so that a slow chunk animates when its page actually appears.
// Keep the shell and all React state mounted. Only the main content moves.
export default function PageMotion({ main, route, tabIndex, guided = false }) {
  const previous = useRef(null)
  const listScroll = useRef(0)
  useLayoutEffect(() => {
    const page = main.current ?? document.querySelector('.app-shell main')
    const from = previous.current
    previous.current = { route, tabIndex }
    if (!page || from?.route === route) return
    const isPhone = window.matchMedia('(max-width: 760px)').matches
    const sameTab = from?.tabIndex === tabIndex
    const depth = route.split('/').length - (from?.route.split('/').length ?? 0)
    const direction = sameTab
      ? Math.sign(depth)
      : Math.sign(tabIndex - (from?.tabIndex ?? tabIndex))
    if (from && !guided) {
      const returning = route === '/patients' && sameTab
      window.scrollTo({ top: returning ? listScroll.current : 0, behavior: 'instant' })
    }
    let animation
    if (page.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const distance = isPhone ? (sameTab ? 23 : 10) : 0
      const x = direction * distance
      const y = x ? 0 : sameTab ? 9 : 4
      animation = page.animate(
        [
          { opacity: 0.72, transform: 'translate3d(' + x + 'px,' + y + 'px,0)' },
          { opacity: 1, transform: 'translate3d(0,0,0)' },
        ],
        { duration: isPhone ? 225 : 180, easing: 'cubic-bezier(.22,.8,.26,1)' },
      )
    }
    return () => {
      animation?.cancel()
      if (route === '/patients') listScroll.current = window.scrollY
    }
  }, [route, tabIndex, main, guided])
  return null
}
