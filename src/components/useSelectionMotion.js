import { useLayoutEffect, useRef } from 'react'
import './SelectionMotion.css'

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Move the highlight in the scrollable content's coordinates. Reading layout
// offsets (not viewport rects) also keeps it aligned during a dialog animation.
function place(group, item) {
  if (!item?.offsetWidth) {
    delete group.dataset.marked
    return
  }
  const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = item
  group.style.setProperty('--pick-x', x + 'px')
  group.style.setProperty('--pick-y', y + 'px')
  group.style.setProperty('--pick-w', w + 'px')
  group.style.setProperty('--pick-h', h + 'px')
  group.dataset.marked = ''
}

export function highlightOption(event) {
  const option = event.target.closest('[role="option"]')
  if (option && !option.matches('[data-disabled]')) place(event.currentTarget, option)
}

// No cloned label. Names and clinical values never linger in a departing layer.
// The element, keyboard focus and accessible value are all updated immediately.
export function useValueSlide(value, index = 0) {
  const ref = useRef(null)
  const previous = useRef({ value, index })
  useLayoutEffect(() => {
    const from = previous.current
    previous.current = { value, index }
    const node = ref.current
    if (!node?.animate || value === from.value || reduced()) return
    const motion = node.animate(
      [
        { opacity: 0.25, transform: 'translateY(' + (index < from.index ? -8 : 8) + 'px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: 190, easing: 'cubic-bezier(.18,.78,.24,1)', id: 'selected-value' },
    )
    return () => motion.cancel()
  }, [value, index])
  return ref
}

export function useSelectionSlide(value, count, variant) {
  const ref = useRef(null)
  const previous = useRef(value)
  useLayoutEffect(() => {
    const group = ref.current
    const selected = group.querySelector(
      ':scope > [aria-pressed=true], :scope > [aria-selected=true]',
    )
    const align = () => place(group, selected)
    align()
    const changed = previous.current !== value
    previous.current = value
    if (selected && group.scrollWidth > group.clientWidth && variant !== 'list') {
      const left = selected.offsetLeft
      const right = left + selected.offsetWidth
      const offset =
        left < group.scrollLeft
          ? left - 5
          : right > group.scrollLeft + group.clientWidth
            ? right - group.clientWidth + 5
            : null
      if (offset !== null)
        group.scrollTo({ left: offset, behavior: changed && !reduced() ? 'smooth' : 'instant' })
    }
    if (!selected) return
    const observer = new ResizeObserver(align)
    observer.observe(group)
    // A label before the current button can change width without a group resize,
    // for example when the count of unpaid sessions changes.
    for (const button of group.children) observer.observe(button)
    return () => observer.disconnect()
  }, [value, count, variant])
  return ref
}
