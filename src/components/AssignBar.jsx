import { useState } from 'react'
import { supabase, localDate } from '../lib/supabase'
import { flush } from '../lib/saveQueue'
import { weekRange } from '../lib/dates'

// Shown on a draft programme that has a client: pick a start date and make it live
export default function AssignBar({ programme: p, totalDays, act }) {
  const [start, setStart] = useState(localDate())
  const assign = () => window.confirm(`Assign "${p.name}" to ${p.clients.full_name}? Week 1 runs ${weekRange(start)}. Any current block is kept as history.`)
    && act(async () => { await flush(); return supabase.rpc('assign_programme', { pid: p.id, starts: start }) })
  return (
    <section className="card space-y-3 border-lime-400/40">
      <div>
        <h2 className="font-semibold">Ready to assign?</h2>
        <p className="text-sm text-neutral-400">The client sees each week's days as soon as it starts. Week 1 begins on the date you choose.</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm">Start date<input className="input" type="date" min={localDate()} value={start} onChange={(e) => setStart(e.target.value)} /></label>
        <button className="btn" disabled={!start || totalDays === 0} onClick={assign}>Assign to {p.clients.full_name}</button>
      </div>
      {totalDays === 0 && <p className="text-sm text-amber-400">Add at least one training day first.</p>}
    </section>
  )
}
