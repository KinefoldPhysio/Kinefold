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
    let animation, observer
    function reveal() {
      if (page.querySelector(':scope > .load-status')) return
      observer?.disconnect()
      if (from && route === '/patients' && sameTab && !guided) {
        // A returning directory can be much taller than the loading state.
        window.scrollTo({ top: listScroll.current, behavior: 'instant' })
      }
      if (page.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const distance = isPhone ? (sameTab ? 12 : 7) : 0
        const x = direction * distance
        const y = x ? 0 : sameTab ? 6 : 4
        animation = page.animate(
          [
            { opacity: 0.54, transform: 'translate3d(' + x + 'px,' + y + 'px,0)' },
            { opacity: 1, transform: 'translate3d(0,0,0)' },
          ],
          { duration: isPhone ? 220 : 205, easing: 'cubic-bezier(.2,.75,.24,1)' },
        )
      }
    }
    // Wait for the real first screen instead of animating a spinner that
    // might be replaced on the next frame. Never keep a copy of a chart.
    if (page.querySelector(':scope > .load-status')) {
      observer = new MutationObserver(reveal)
      observer.observe(page, { childList: true })
    } else reveal()
    return () => {
      observer?.disconnect()
      animation?.cancel()
      if (route === '/patients') listScroll.current = window.scrollY
    }
  }, [route, tabIndex, main, guided])
  return null
}
