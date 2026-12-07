import { useState } from 'react'
import ExercisePicker from './ExercisePicker'
import PrescriptionRow from './PrescriptionRow'
import { supabase } from '../lib/supabase'
import { queue, flush } from '../lib/saveQueue'

// One training day as a card: a summary line that opens into everything you can edit
export default function DayEditor({ day, weeks, weekIndex, library, locked, open, onToggle, onOpen, act }) {
  const [title, setTitle] = useState(day.title ?? '')
  const [notes, setNotes] = useState(day.session_notes ?? '')
  const [picking, setPicking] = useState(null) // 'warmup' | 'main'
  const [newId, setNewId] = useState(null)
  const [copyTo, setCopyTo] = useState('')
  const [error, setError] = useState('')
  const items = [...day.prescribed_exercises].sort((a, b) => a.position - b.position)
  const others = weeks.map((w, i) => ({ id: w.id, i })).filter((w) => w.id !== day.week_id)

  const update = (values) => queue(async () => {
    const { error } = await supabase.from('training_days').update(values).eq('id', day.id)
    setError(error ? `Not saved: ${error.message}` : '')
    if (!error) Object.assign(day, values)
  })

  const add = (exercise) => act(async () => {
    const position = Math.max(0, ...items.map((i) => i.position)) + 1
    const result = await supabase.from('prescribed_exercises').insert({ training_day_id: day.id, exercise_id: exercise.id, section: picking, position }).select('id').single()
    if (!result.error) { setNewId(result.data.id); setPicking(null) }
    return result
  })

  const move = (list, index, step) => act(async () => {
    const order = [...list]
    ;[order[index], order[index + step]] = [order[index + step], order[index]]
    const results = await Promise.all(order.map((item, i) => supabase.from('prescribed_exercises').update({ position: i + 1 }).eq('id', item.id)))
    return results.find((r) => r.error) ?? {}
  })

  async function duplicate() {
    const r = await act(async () => { await flush(); return supabase.rpc('copy_day', { source_day: day.id }) })
    if (r?.data) onOpen(r.data)
  }

  return (
    <section className="card !p-0">
      <div className="flex items-center gap-2 p-3">
        <button type="button" className="min-w-0 flex-1 text-left" aria-expanded={open} onClick={onToggle}>
          <span className="font-semibold">Day {day.day_number}</span>{day.title && <span className="text-neutral-400"> · {day.title}</span>}
          <span className="block text-sm text-neutral-400">{items.length ? `${items.length} exercise${items.length === 1 ? '' : 's'}` : 'No exercises yet'}</span>
        </button>
        {!locked && <button className="btn-ghost !px-3 !py-1" onClick={duplicate} aria-label={`Duplicate Day ${day.day_number}`}>Duplicate</button>}
        <span aria-hidden="true" className="px-1 text-neutral-500">{open ? '▴' : '▾'}</span>
      </div>
      {open && <div className="space-y-4 border-t border-neutral-800 p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-neutral-400">Label (optional)
            <input className="input text-white" placeholder="e.g. Lower body" disabled={locked} value={title} onChange={(e) => setTitle(e.target.value)}
              onBlur={() => { const t = title.trim(); setTitle(t); if (t !== (day.title ?? '')) update({ title: t }) }} />
          </label>
          <label className="block text-xs text-neutral-400">Session notes
            <textarea className="input text-white" rows={1} disabled={locked} value={notes} onChange={(e) => setNotes(e.target.value)}
              onBlur={() => { if (notes !== (day.session_notes ?? '')) update({ session_notes: notes || null }) }} />
          </label>
        </div>
        {[['warmup', 'Warm-up'], ['main', 'Main exercises']].map(([section, heading]) => {
          const list = items.filter((i) => i.section === section)
          return (
            <div key={section} className="space-y-2">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">{heading}</h3>
              {list.length > 0 && <ul className="space-y-2">
                {list.map((item, i) => <PrescriptionRow key={item.id} item={item} locked={locked} isNew={item.id === newId} first={i === 0} last={i === list.length - 1}
                  onMove={(step) => move(list, i, step)} onRemove={() => window.confirm(`Remove ${item.exercises.name}?`) && act(() => supabase.from('prescribed_exercises').delete().eq('id', item.id))} />)}
              </ul>}
              {!locked && (picking === section
                ? <ExercisePicker library={library} onPick={add} onClose={() => setPicking(null)} />
                : <button className="btn-ghost" onClick={() => setPicking(section)}>+ Add {section === 'warmup' ? 'warm-up' : 'exercise'}</button>)}
            </div>
          )
        })}
        {error && <p role="alert" className="text-sm text-amber-400">{error}</p>}
        {!locked && <div className="flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-3">
          {others.length > 0 && <>
            <select className="input !w-auto !py-1 !text-sm" aria-label="Copy to week" value={copyTo} onChange={(e) => setCopyTo(e.target.value)}>
              <option value="">Copy to another week…</option>{others.map((w) => <option key={w.id} value={w.id}>Week {w.i + 1}</option>)}
            </select>
            <button className="btn-ghost !py-1" disabled={!copyTo} onClick={() => act(async () => { await flush(); const r = await supabase.rpc('copy_day', { source_day: day.id, target_week: copyTo }); if (!r.error) setCopyTo(''); return r })}>Copy</button>
          </>}
          <span className="flex-1" />
          <button className="btn-ghost !px-2 !py-1" disabled={day.day_number === 1} onClick={() => act(async () => { await flush(); return supabase.rpc('move_day', { did: day.id, step: -1 }) })} aria-label={`Move Day ${day.day_number} earlier`}>↑</button>
          <button className="btn-ghost !px-2 !py-1" onClick={() => act(async () => { await flush(); return supabase.rpc('move_day', { did: day.id, step: 1 }) })} aria-label={`Move Day ${day.day_number} later`}>↓</button>
          <button className="btn-ghost !py-1 text-red-400" onClick={() => window.confirm(`Delete Day ${day.day_number}?`) && act(async () => { await flush(); return supabase.rpc('delete_day', { did: day.id }) })}>Delete day</button>
        </div>}
      </div>}
    </section>
  )
}
