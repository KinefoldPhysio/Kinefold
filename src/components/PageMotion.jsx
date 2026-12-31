import { useLayoutEffect, useRef } from 'react'
import './PageMotion.css'

let patientDirectoryScroll = 0
let restoringPatientDirectory = false

// Inside Suspense so that a slow chunk animates when its page actually appears.
// Keep the shell and all React state mounted. Only the main content moves.
export default function PageMotion({ main, route, tabIndex, guided = false }) {
  const previous = useRef(null)
  const listScroll = useRef(0)
  useLayoutEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
  }, [])
  useLayoutEffect(() => {
    if (route !== '/patients') return
    const returningFromPatient = previous.current?.route?.startsWith('/patients/')
    const capture = () => {
      if (restoringPatientDirectory) return
      listScroll.current = patientDirectoryScroll = window.scrollY
    }
    const beforePatientNavigation = (event) => {
      const target = event.target
      if (target instanceof Element && target.closest('a[href^="#/patients/"]')) {
        capture()
        window.removeEventListener('scroll', capture)
      }
    }
    if (returningFromPatient) {
      restoringPatientDirectory = true
      listScroll.current = patientDirectoryScroll
    }
    else capture()
    window.addEventListener('scroll', capture, { passive: true })
    document.addEventListener('click', beforePatientNavigation, true)
    return () => {
      window.removeEventListener('scroll', capture)
      document.removeEventListener('click', beforePatientNavigation, true)
    }
  }, [route])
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
      window.scrollTo({ top: returning ? patientDirectoryScroll : 0, behavior: 'instant' })
    }
    let animation, observer
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const stopWhenReduced = () => { if (motion.matches) animation?.cancel() }
    motion.addEventListener('change', stopWhenReduced)
    function reveal() {
      if (page.querySelector('.load-status')) return
      observer?.disconnect()
      const returningToDirectory = from && route === '/patients' && sameTab && !guided
      if (from && !guided && !returningToDirectory) page.focus({ preventScroll: true })
      if (returningToDirectory) {
        // A returning directory can be much taller than the loading state.
        window.scrollTo({ top: patientDirectoryScroll, behavior: 'instant' })
        requestAnimationFrame(() => requestAnimationFrame(() => {
          page.focus({ preventScroll: true })
          window.scrollTo({ top: patientDirectoryScroll, behavior: 'instant' })
          requestAnimationFrame(() => {
            patientDirectoryScroll = window.scrollY
            restoringPatientDirectory = false
          })
        }))
      }
      if (page.animate && !motion.matches && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
        const distance = isPhone ? (sameTab ? 18 : Math.min(96, page.clientWidth * .23)) : 0
        const x = direction * distance
        const y = x ? 0 : sameTab ? 6 : 4
        animation = page.animate(
          [
            { opacity: 0.54, transform: 'translate3d(' + x + 'px,' + y + 'px,0)' },
            { opacity: 1, transform: 'translate3d(0,0,0)' },
          ],
          { duration: isPhone ? 315 : 205, easing: 'cubic-bezier(.2,.75,.24,1)' },
        )
      }
    }
    // Wait for the real first screen instead of animating a spinner that
    // might be replaced on the next frame. Never keep a copy of a chart.
    if (page.querySelector('.load-status')) {
      observer = new MutationObserver(reveal)
      observer.observe(page, { childList: true, subtree: true })
    } else reveal()
    return () => {
      motion.removeEventListener('change', stopWhenReduced)
      observer?.disconnect()
      animation?.cancel()
    }
  }, [route, tabIndex, main, guided])
  return null
}
