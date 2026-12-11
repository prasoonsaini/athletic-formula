import { useState } from 'react'
import ExerciseForm from '../components/ExerciseForm'
import VideoPlayer from '../components/VideoPlayer'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'
import { removeFile } from '../lib/files'
import { categories } from '../lib/categories'

function ExerciseCard({ exercise: x, onEdit, onChanged }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  async function setArchived(is_archived) {
    const { error } = await supabase.from('exercises').update({ is_archived }).eq('id', x.id)
    if (error) setError(error.message)
    else onChanged()
  }

  async function copy() {
    const { id, created_at, is_shared, coach_id, ...rest } = x
    const { error } = await supabase.from('exercises').insert({ ...rest, name: `${x.name} (my copy)` })
    if (error) setError(error.message)
    else onChanged()
  }

  async function remove() {
    if (!window.confirm(`Delete "${x.name}"?`)) return
    const { error } = await supabase.from('exercises').delete().eq('id', x.id)
    if (error?.code === '23503') {
      if (window.confirm('This exercise is used in a programme, so it cannot be deleted. Archive it instead?')) await setArchived(true)
    } else if (error) setError(error.message)
    else { await removeFile('exercise-videos', x.video_path); onChanged() }
  }

  return (
    <li className="card space-y-3">
      <button className="w-full text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="font-semibold">{x.name}{x.is_shared && <span className="ml-2 rounded-full border border-neutral-700 px-2 py-0.5 align-middle text-xs font-normal text-neutral-400">Shared</span>}</span>
        <span className="block text-sm text-neutral-400">{x.category}{x.equipment && ` · ${x.equipment}`}</span>
      </button>
      {open && <>
        <VideoPlayer url={x.video_url} path={x.video_path} title={x.name} />
        {x.instructions && <p className="whitespace-pre-wrap text-sm"><b>Instructions</b><br />{x.instructions}</p>}
        {x.coaching_cues && <p className="whitespace-pre-wrap text-sm"><b>Coaching cues</b><br />{x.coaching_cues}</p>}
        {x.is_shared ? <div className="flex flex-wrap items-center gap-2">
          <button className="btn-ghost" onClick={copy}>Make my own copy</button>
          <span className="text-sm text-neutral-500">Shared with all coaches. Make a copy to change it.</span>
        </div> : <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={onEdit}>Edit</button>
          {x.is_archived && <button className="btn-ghost" onClick={() => setArchived(false)}>Restore</button>}
          <button className="btn-ghost text-red-400" onClick={remove}>Delete</button>
        </div>}
      </>}
      {error && <p role="alert" className="text-sm text-amber-400">{error}</p>}
    </li>
  )
}

export default function ExerciseLibrary() {
  const { data, error, loading, reload } = useQuery(() => supabase.from('exercises').select('*').order('name'))
  const [editing, setEditing] = useState(null) // null = list, 'new', or an exercise
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [archived, setArchived] = useState(false)

  const shown = data?.filter((x) => x.is_archived === archived && (!category || x.category === category)
    && `${x.name} ${x.equipment ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center gap-3">
        <h1 className="text-2xl font-bold">Exercise library</h1>
        {!editing && <button className="btn" onClick={() => setEditing('new')}>Add exercise</button>}
      </div>
      {editing ? (
        <ExerciseForm exercise={editing === 'new' ? null : editing} onCancel={() => setEditing(null)}
          onDone={async () => { await reload(); setEditing(null) }} />
      ) : <>
        <div className="grid gap-2 sm:grid-cols-2">
          <input className="input" aria-label="Search exercises" placeholder="Search by name or equipment" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="input" aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <label className="text-sm text-neutral-400"><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Show archived</label>
        {error ? <p role="alert" className="text-amber-400">{error.message}</p>
          : loading ? <p className="text-neutral-400">Loading…</p>
          : !shown.length ? <p className="card text-neutral-400">No exercises found.</p>
          : <ul className="grid gap-3 lg:grid-cols-2 items-start">{shown.map((x) => <ExerciseCard key={x.id} exercise={x} onEdit={() => setEditing(x)} onChanged={reload} />)}</ul>}
      </>}
    </div>
  )
}
