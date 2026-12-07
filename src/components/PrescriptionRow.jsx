import { useState } from 'react'
import VideoPlayer from './VideoPlayer'
import { supabase } from '../lib/supabase'
import { queue } from '../lib/saveQueue'
import { defaultFormat, formats, labels } from '../lib/formats'

const summarise = (v) => [
  v.sets && v.reps ? `${v.sets} × ${v.reps}` : v.sets ? `${v.sets} sets` : v.reps ? `${v.reps} reps` : '',
  v.distance, v.duration, v.work_rest && `work:rest ${v.work_rest}`, v.load_intensity, v.rest && `rest ${v.rest}`,
].filter(Boolean).join(' · ')

// One prescribed exercise: a single summary line that opens into the full set of fields
export default function PrescriptionRow({ item, locked, isNew, first, last, onMove, onRemove }) {
  const x = item.exercises
  const [values, setValues] = useState(() => Object.fromEntries([...Object.keys(labels), 'instructions'].map((k) => [k, item[k] ?? ''])))
  const [saved, setSaved] = useState(values)
  const [format, setFormat] = useState(() => defaultFormat(x.category))
  const [open, setOpen] = useState(isNew)
  const [video, setVideo] = useState(isNew)
  const [error, setError] = useState('')
  // Always show a field that already has a value, whatever format is selected
  const shown = Object.keys(labels).filter((k) => formats[format].includes(k) || values[k] !== '')

  function save(key) {
    const value = String(values[key]).trim()
    if (value === String(saved[key])) return
    queue(async () => {
      const { error } = await supabase.from('prescribed_exercises').update({ [key]: value || null }).eq('id', item.id)
      setError(error ? `Not saved: ${error.message}` : '')
      if (!error) { setSaved((s) => ({ ...s, [key]: value })); item[key] = value || null }
    })
  }
  const bind = (key) => ({ value: values[key], disabled: locked, onChange: (e) => setValues({ ...values, [key]: e.target.value }), onBlur: () => save(key) })

  return (
    <li className="rounded-lg border border-neutral-800 bg-neutral-950">
      <div className="flex items-start gap-2 p-3">
        <button type="button" className="min-w-0 flex-1 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
          <p className="font-semibold">{x.name}</p>
          <p className="truncate text-sm text-neutral-400">{summarise(values) || (locked ? 'No prescription' : 'Tap to set sets, reps and more')}</p>
        </button>
        {!locked && <div className="flex shrink-0 gap-1">
          <button className="btn-ghost !px-2 !py-1" disabled={first} onClick={() => onMove(-1)} aria-label={`Move ${x.name} up`}>↑</button>
          <button className="btn-ghost !px-2 !py-1" disabled={last} onClick={() => onMove(1)} aria-label={`Move ${x.name} down`}>↓</button>
          <button className="btn-ghost !px-2 !py-1 text-red-400" onClick={onRemove} aria-label={`Remove ${x.name}`}>✕</button>
        </div>}
      </div>
      {open && <div className="space-y-3 border-t border-neutral-800 p-3">
        {!locked && <label className="block text-xs text-neutral-400">Format
          <select className="input !w-auto !py-1 !text-sm" value={format} onChange={(e) => setFormat(e.target.value)}>{Object.keys(formats).map((f) => <option key={f}>{f}</option>)}</select>
        </label>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {shown.map((k) => <label key={k} className="text-xs text-neutral-400">{labels[k]}
            <input className="input text-white" type={k === 'sets' ? 'number' : 'text'} min={k === 'sets' ? 1 : undefined} {...bind(k)} />
          </label>)}
        </div>
        <label className="block text-xs text-neutral-400">Instructions for this exercise<textarea className="input text-white" rows={2} {...bind('instructions')} /></label>
        <button className="text-sm text-lime-400 underline" onClick={() => setVideo(!video)}>{video ? 'Hide video' : 'Show video'}</button>
        {video && <div className="max-w-md"><VideoPlayer url={x.video_url} path={x.video_path} title={x.name} /></div>}
        {error && <p role="alert" className="text-sm text-amber-400">{error}</p>}
      </div>}
    </li>
  )
}
