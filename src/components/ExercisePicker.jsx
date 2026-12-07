import { useState } from 'react'
import { categories } from '../lib/categories'

export default function ExercisePicker({ library, onPick, onClose }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const shown = library.filter((x) => (!category || x.category === category) && x.name.toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <div className="rounded-md border border-lime-400/40 p-3 space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <input className="input" autoFocus aria-label="Search library" placeholder="Search library" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input" aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      <ul className="max-h-56 overflow-y-auto divide-y divide-neutral-800">
        {shown.map((x) => <li key={x.id}><button className="w-full text-left py-2 hover:text-lime-400" onClick={() => onPick(x)}>{x.name} <span className="text-xs text-neutral-500">{x.category}</span></button></li>)}
        {!shown.length && <li className="py-2 text-neutral-400">Nothing found. Add exercises in the library first.</li>}
      </ul>
      <button className="btn-ghost" onClick={onClose}>Close</button>
    </div>
  )
}
