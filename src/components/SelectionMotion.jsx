import { Children } from 'react'
import { useSelectionSlide } from './useSelectionMotion'

// Reuse the actual buttons, including the existing form, keyboard and
// screen-reader semantics. No indicator element changes the flex/grid order.
export default function SlideGroup({ value, children, variant = 'segment', ...attributes }) {
  const ref = useSelectionSlide(value, Children.count(children), variant)
  return (
    <div {...attributes} ref={ref} data-slide={variant}>
      {children}
    </div>
  )
}
