import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, localDate } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'
import { sessionFields } from '../lib/useAdherence'
import { niceDate, weekRange } from '../lib/dates'
import { one } from '../lib/adherence'
import { sessionName, startOf, stateLabel, stateOf } from '../lib/sessions'

export default function History() {
  const today = localDate()
  const sessions = useQuery(() => supabase.from('workout_sessions').select(`${sessionFields}, session_feedback(rpe, had_discomfort)`).lte('week_start', today).order('week_start', { ascending: false }).order('day_number', { ascending: false }).limit(300))
  const [filter, setFilter] = useState('all')

  if (sessions.loading) return <p className="text-neutral-400">Loading…</p>
  if (sessions.error) return <p role="alert" className="text-amber-400">{sessions.error.message}</p>

  const past = sessions.data.map((s) => ({ s, state: stateOf(s, today) })).filter((x) => x.state === 'completed' || x.state === 'missed')
  const shown = past.filter((x) => filter === 'all' || x.state === filter)
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">History</h1>
      <div className="flex gap-2">
        {[['all', 'All'], ['completed', 'Completed'], ['missed', 'Missed']].map(([k, label]) =>
          <button key={k} aria-pressed={filter === k} className={filter === k ? 'btn' : 'btn-ghost'} onClick={() => setFilter(k)}>{label}</button>)}
      </div>
      <section className="card">
        {!shown.length ? <p className="text-neutral-400">Nothing here yet.</p> : <ul className="divide-y divide-neutral-800">
          {shown.map(({ s, state }) => { const f = one(s.session_feedback); return (
            <li key={s.id}><Link to={`/client/workout/${s.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-lime-400">
              <span className="min-w-0"><span className="block truncate">{sessionName(s)}</span>
                <span className="block text-sm text-neutral-400">{state === 'completed' && s.completed_at ? niceDate(new Date(s.completed_at).toLocaleDateString('en-CA')) : weekRange(startOf(s))}</span></span>
              <span className="shrink-0 text-right text-sm text-neutral-400">{stateLabel[state]}{f && ` · RPE ${f.rpe}`}{state === 'completed' && !f && <span className="text-amber-400"> · feedback needed</span>} →</span>
            </Link></li>) })}
        </ul>}
      </section>
    </div>
  )
}
