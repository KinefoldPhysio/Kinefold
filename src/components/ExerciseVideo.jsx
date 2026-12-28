import { CirclePlay, ExternalLink } from 'lucide-react'
import { videoFor } from '../lib/library-videos'
import { watchLink } from '../lib/prescriptions'
import './ExerciseVideo.css'

// Only the library passes the suggested video. A saved plan must explicitly
// provide a video ID. An edit of the directory cannot add or replace that ID.
export default function ExerciseVideo({ reference, video }) {
  const url = watchLink(video)
  if (!url) return null
  const source = videoFor(reference)
  const match = source?.id === video ? source : null
  return (
    <div className="movement-video">
      <a href={url} target="_blank" rel="noreferrer noopener" referrerPolicy="no-referrer">
        <CirclePlay size={22} strokeWidth={1.75} aria-hidden />
        <span>
          Watch on YouTube
          <span className="video-source">
            {match?.channel || 'Chosen by your clinician'} · Opens separately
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
