import { useState } from 'react'
import VideoPlayer from './VideoPlayer'
import { labels } from '../lib/formats'

// One exercise as the client (or coach) reads it. Nothing here can edit the prescription.
export default function ExerciseBlock({ number, data, done, onToggle }) {
  const [video, setVideo] = useState(false)
  const hasVideo = data.video_url || data.video_path
  const values = Object.entries(labels).filter(([k]) => data[k] !== null && data[k] !== undefined && data[k] !== '')
  return (
    <section className={`card space-y-3 ${done ? 'border-lime-400/60' : ''}`}>
      <div>
        <h3 className="text-lg font-semibold"><span className="text-neutral-500">{number}.</span> {data.name}</h3>
        {data.equipment && <p className="text-sm text-neutral-400">{data.equipment}</p>}
      </div>
      {values.length > 0 && <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {values.map(([k, label]) => <div key={k} className="rounded-md bg-neutral-950 p-2"><dt className="text-xs text-neutral-400">{label}</dt><dd className="break-words font-semibold">{data[k]}</dd></div>)}
      </dl>}
      {data.instructions && <p className="whitespace-pre-wrap border-l-2 border-lime-400 pl-3 text-sm">{data.instructions}</p>}
      {(data.exercise_instructions || data.coaching_cues) && <details className="text-sm">
        <summary className="cursor-pointer text-neutral-400">How to do it</summary>
        {data.exercise_instructions && <p className="mt-2 whitespace-pre-wrap">{data.exercise_instructions}</p>}
        {data.coaching_cues && <p className="mt-2 whitespace-pre-wrap"><b>Cues:</b> {data.coaching_cues}</p>}
      </details>}
      {hasVideo && <>
        <button className="btn-ghost w-full" onClick={() => setVideo(!video)}>{video ? 'Hide video' : '▶ Watch demo'}</button>
        {video && <VideoPlayer url={data.video_url} path={data.video_path} title={data.name} />}
      </>}
      {onToggle ? <button aria-pressed={done} className={`${done ? 'btn' : 'btn-ghost'} w-full !py-3`} onClick={() => onToggle(!done)}>{done ? '✓ Completed' : 'Mark as done'}</button>
        : done !== undefined && <p className={`text-sm ${done ? 'text-lime-400' : 'text-neutral-500'}`}>{done ? '✓ Completed' : 'Not completed'}</p>}
    </section>
  )
}
