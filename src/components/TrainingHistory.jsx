import { Link } from 'react-router-dom'
import { supabase, localDate } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'
import { niceDate, weekRange } from '../lib/dates'
import { sessionName, stateLabel, stateOf } from '../lib/sessions'
import { one } from '../lib/adherence'

// Current and previous training blocks
export function Blocks({ clientId, forCoach }) {
  const { data, error, loading } = useQuery(() => supabase.from('programmes').select('id, name, status, start_date').eq('client_id', clientId).neq('status', 'draft').order('start_date', { ascending: false }), [clientId])
  if (error) return <p role="alert" className="card text-amber-400">{error.message}</p>
  if (loading) return <p className="card text-neutral-400">Loading…</p>
  const name = (p) => forCoach ? <Link className="underline" to={`/coach/programmes/${p.id}`}>{p.name}</Link> : <span>{p.name}</span>
  const current = data.filter((p) => p.status === 'active')
  const previous = data.filter((p) => p.status !== 'active')
  return (
    <>
      <section className="card">
        <h2 className="mb-1 font-semibold">Current programme</h2>
        {!current.length ? <p className="text-neutral-400">No programme assigned yet.</p> : current.map((p) => <p key={p.id} className="flex justify-between gap-3">{name(p)}<span className="text-neutral-400">since {niceDate(p.start_date)}</span></p>)}
      </section>
      <section className="card">
        <h2 className="mb-1 font-semibold">Previous training blocks</h2>
        {!previous.length ? <p className="text-neutral-400">No previous blocks.</p> : <ul className="divide-y divide-neutral-800">{previous.map((p) => <li key={p.id} className="flex justify-between gap-3 py-2">{name(p)}<span className="text-neutral-400">{p.start_date ? niceDate(p.start_date) : ''}</span></li>)}</ul>}
      </section>
    </>
  )
}

// Finished and missed workouts, newest first
export default function TrainingHistory({ clientId, forCoach }) {
  const today = localDate()
  const { data, error, loading } = useQuery(() => supabase.from('workout_sessions').select('id, title, status, scheduled_date, week_start, week_number, day_number, completed_at, session_feedback(rpe, had_discomfort)').eq('client_id', clientId).lte('scheduled_date', today).order('scheduled_date', { ascending: false }).order('day_number', { ascending: false }).limit(80), [clientId])
  const rows = data?.filter((s) => ['completed', 'missed'].includes(stateOf(s, today))) ?? []
  return (
    <section className="card">
      <h2 className="mb-1 font-semibold">Workout history (completed and missed)</h2>
      {error ? <p role="alert" className="text-amber-400">{error.message}</p>
        : loading ? <p className="text-neutral-400">Loading…</p>
        : !rows.length ? <p className="text-neutral-400">No workouts yet.</p>
        : <ul className="divide-y divide-neutral-800">{rows.map((s) => {
            const f = one(s.session_feedback)
            return (
              <li key={s.id}>
                <Link className="flex items-center justify-between gap-3 py-3 hover:text-lime-400" to={`${forCoach ? '/coach/sessions' : '/client/workout'}/${s.id}`}>
                  <span className="min-w-0"><span className="block truncate">{sessionName(s)}</span><span className="block text-sm text-neutral-400">{s.week_start ? weekRange(s.week_start) : niceDate(s.scheduled_date)}</span></span>
                  <span className="shrink-0 text-right text-sm text-neutral-400">{stateLabel[stateOf(s, today)]}{f && ` · RPE ${f.rpe}`}{f?.had_discomfort && <span className="text-amber-400"> · ⚠</span>}</span>
                </Link>
              </li>)
          })}</ul>}
    </section>
  )
}
