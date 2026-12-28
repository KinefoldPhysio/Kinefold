import { useState } from 'react'
import { Field } from '../components/UI'
import ExerciseVideo from '../components/ExerciseVideo'
import { videoFor } from '../lib/library-videos'
import { watchLink, videoCode } from '../lib/prescriptions'

export default function VideoChoice({ reference, url, onChange }) {
  const demo = videoFor(reference)
  const included = !!demo && videoCode(url) === demo.id
  const [custom, toggle] = useState(!demo || (!!url && !included))
  const [alternate, keep] = useState(included ? '' : url)
  const [previous, remember] = useState(included)
  const customField = (
    <Field
      label="YouTube link"
      hint="Optional. Check the movement first. Written instructions are always included."
    >
      <input
        value={url}
        onChange={(e) => onChange(e.target.value)}
        type="url"
        inputMode="url"
        maxLength={400}
        placeholder="https://youtu.be/…"
      />
    </Field>
  )
  if (!demo) return customField
  return (
    <div className="exercise-reference">
      {custom ? (
        <>
          {customField}
          <button
            type="button"
            className="text-link"
            onClick={() => {
              keep(url)
              onChange(previous ? watchLink(demo.id) : '')
              toggle(false)
            }}
          >
            Back to library video
          </button>
        </>
      ) : (
        <>
          <ExerciseVideo reference={reference} video={demo.id} />
          <div className="video-options">
            <label className="tick">
              <input
                type="checkbox"
                checked={included}
                onChange={(e) => onChange(e.target.checked ? watchLink(demo.id) : '')}
              />
              Include video in plan
            </label>
            <button
              type="button"
              className="text-link"
              onClick={() => {
                remember(included)
                onChange(alternate)
                toggle(true)
              }}
            >
              Use my link
            </button>
          </div>
        </>
      )}
    </div>
  )
}
