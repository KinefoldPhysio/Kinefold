import { useState } from 'react'
import { apiOrigin } from '../platform/runtime'
import { ExternalLink, Play } from 'lucide-react'
import { videoFor } from '../lib/library-videos'
import { watchLink } from '../lib/prescriptions'
import './ExerciseVideo.css'

// Only the library passes the suggested video. A saved plan must explicitly
// provide a video ID. An edit of the directory cannot add or replace that ID.
export default function ExerciseVideo({ reference, video }) {
  const [unavailable, setUnavailable] = useState(null)
  const url = watchLink(video)
  if (!url) return null
  const source = videoFor(reference)
  const match = source?.id === video ? source : null
  return (
    <div className="movement-video">
      <a href={url} target="_blank" rel="noreferrer noopener" referrerPolicy="no-referrer">
        <span className="youtube-preview">
          {match && unavailable !== video && (
            <img
              key={video}
              src={apiOrigin + '/api/exercise-thumbnails/' + video}
              alt=""
              referrerPolicy="no-referrer"
              decoding="async"
              onError={() => setUnavailable(video)}
            />
          )}
          <span className="youtube-play"><Play size={23} fill="currentColor" /></span>
          {(!match || unavailable === video) && <span className="youtube-caption">YouTube</span>}
        </span>
        <span>
          Open on YouTube
          <span className="video-source">
            {match?.channel || 'Added by your clinician'}
          </span>
        </span>
        <ExternalLink size={16} aria-hidden />
      </a>
      {match?.note && (
        <span className="video-note">
          <strong>In this video</strong> {match.note}
        </span>
      )}
    </div>
  )
}
