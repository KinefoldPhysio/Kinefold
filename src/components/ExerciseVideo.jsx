import { ExternalLink } from 'lucide-react'
import { videoFor } from '../lib/library-videos'
import { watchLink } from '../lib/prescriptions'
import './ExerciseVideo.css'

// Only the library passes the suggested video. A saved plan must explicitly
// provide a video ID. An edit of the directory cannot add or replace that ID.
export default function ExerciseVideo({ reference, video }) {
  const url = watchLink(video)
  if (!url) return null
  const embedId = /^[A-Za-z0-9_-]{11}$/.test(video || '') ? video : null
  const source = videoFor(reference)
  const match = source?.id === video ? source : null
  return (
    <div className="movement-video">
      {embedId && <div className="youtube-preview"><iframe
        src={`https://www.youtube-nocookie.com/embed/${embedId}?rel=0`}
        title={`Exercise demonstration: ${source?.channel || 'YouTube'}`}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
      /></div>}
      <a href={url} target="_blank" rel="noreferrer noopener" referrerPolicy="no-referrer">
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
