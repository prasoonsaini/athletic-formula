import { useState } from 'react'
import { categories } from '../lib/categories'
import { supabase } from '../lib/supabase'
import { isWebUrl } from '../lib/files'

export default function ExercisePicker({ library, onPick, onClose }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', category: 'Strength training', video_url: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const shown = library.filter((x) => (!category || x.category === category) && x.name.toLowerCase().includes(search.trim().toLowerCase()))

  // Create a brand new exercise right here and use it straight away. It is also kept in the coach's library for next time.
  async function createAndAdd(e) {
    e.preventDefault()
    const name = form.name.trim()
    const link = form.video_url.trim()
    if (link && !isWebUrl(link)) return setError('The video link must start with http:// or https://')
    setBusy(true); setError('')
    const { data, error } = await supabase.from('exercises').insert({ name, category: form.category, video_url: link || null }).select('id, name, category').single()
    if (error) { setError(error.message); setBusy(false); return }
    await onPick(data)
    setBusy(false)
  }

  return (
    <div className="rounded-md border border-lime-400/40 p-3 space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <input className="input" autoFocus aria-label="Search library" placeholder="Search library" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input" aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      <ul className="max-h-56 overflow-y-auto divide-y divide-neutral-800">
        {shown.map((x) => <li key={x.id}><button className="w-full text-left py-2 hover:text-lime-400" onClick={() => onPick(x)}>{x.name} <span className="text-xs text-neutral-500">{x.category}</span></button></li>)}
        {!shown.length && <li className="py-2 text-neutral-400">Nothing found in your library.</li>}
      </ul>
      {adding ? (
        <form onSubmit={createAndAdd} className="space-y-2 rounded-md bg-neutral-900 p-3">
          <p className="text-sm font-semibold">New exercise</p>
          <input className="input" aria-label="New exercise name" placeholder="Exercise name" required pattern=".*\S.*" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <select className="input" aria-label="New exercise category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories.map((c) => <option key={c}>{c}</option>)}</select>
          <input className="input" type="url" aria-label="New exercise video link (optional)" placeholder="Video link (optional)" value={form.video_url} onChange={(e) => setForm({ ...form, video_url: e.target.value })} />
          {error && <p role="alert" className="text-sm text-amber-400">{error}</p>}
          <div className="flex gap-2"><button className="btn" disabled={busy}>{busy ? 'Adding…' : 'Add to this day'}</button><button type="button" className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button></div>
        </form>
      ) : <button className="btn-ghost w-full" onClick={() => { setForm({ ...form, name: search.trim() }); setAdding(true) }}>Not in the list? Add a new exercise</button>}
      <button className="btn-ghost" onClick={onClose}>Close</button>
    </div>
  )
}
