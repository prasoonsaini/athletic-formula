import { useState } from 'react'
import Field from './Field'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { isWebUrl, removeFile, uploadFile } from '../lib/files'
import { categories } from '../lib/categories'

export default function ExerciseForm({ exercise, onDone, onCancel }) {
  const { profile } = useAuth()
  const [form, setForm] = useState({
    name: exercise?.name ?? '', category: exercise?.category ?? categories[0], video_url: exercise?.video_url ?? '',
    equipment: exercise?.equipment ?? '', instructions: exercise?.instructions ?? '', coaching_cues: exercise?.coaching_cues ?? '',
  })
  const [file, setFile] = useState(null)
  const [remove, setRemove] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const bind = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) })

  async function submit(e) {
    e.preventDefault()
    const link = form.video_url.trim()
    if (link && !isWebUrl(link)) return setError('The video link must start with http:// or https://')
    setBusy(true)
    setError('')
    let uploaded = null
    try {
      if (file) uploaded = await uploadFile('exercise-videos', profile.id, file, 50)
      const values = { ...form, name: form.name.trim(), video_url: link || null,
        video_path: uploaded ?? (remove ? null : exercise?.video_path ?? null) }
      const { error } = exercise
        ? await supabase.from('exercises').update(values).eq('id', exercise.id)
        : await supabase.from('exercises').insert(values)
      if (error) throw error
      if (exercise?.video_path && exercise.video_path !== values.video_path) await removeFile('exercise-videos', exercise.video_path)
      onDone()
    } catch (err) {
      await removeFile('exercise-videos', uploaded)
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="card grid gap-3 md:grid-cols-2">
      <h2 className="font-semibold md:col-span-2">{exercise ? 'Edit exercise' : 'New exercise'}</h2>
      <Field label="Exercise name" required pattern=".*\S.*" {...bind('name')} />
      <Field label="Movement category" options={categories} {...bind('category')} />
      <Field label="YouTube or other video link (optional)" type="url" {...bind('video_url')} />
      <label className="block text-sm">Or upload a video (optional, MP4, MOV, WebM, max 50 MB)
        <input className="input" type="file" accept="video/mp4,video/quicktime,video/webm" onChange={(e) => setFile(e.target.files[0] ?? null)} />
      </label>
      {exercise?.video_path && !file && <label className="text-sm md:col-span-2"><input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} /> Remove the uploaded video</label>}
      <p className="text-xs text-neutral-400 md:col-span-2">Videos are optional. An uploaded video is shown instead of the link.</p>
      <Field label="Equipment required" wide {...bind('equipment')} />
      <Field label="Execution instructions" area {...bind('instructions')} />
      <Field label="Coaching cues" area {...bind('coaching_cues')} />
      {error && <p role="alert" className="text-sm text-amber-400 md:col-span-2">{error}</p>}
      <div className="flex gap-2 md:col-span-2">
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save exercise'}</button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
