import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ExerciseBlock from '../components/ExerciseBlock'
import FeedbackForm from '../components/FeedbackForm'
import FeedbackSummary from '../components/FeedbackSummary'
import { one } from '../lib/adherence'
import { supabase, localDate } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'
import { loadWorkout } from '../lib/workout'
import { queue, flush } from '../lib/saveQueue'
import { niceDate, weekRange } from '../lib/dates'
import { sessionName, startOf, stateLabel, stateOf } from '../lib/sessions'

function View({ id, isClient }) {
  const { data: s, error, loading, reload } = useQuery(() => loadWorkout(id, isClient), [id])
  const [ticks, setTicks] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const back = <button className="text-sm text-neutral-400" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(isClient ? '/client' : '/coach', { replace: true }))}>← Back</button>

  if (loading) return <p className="text-neutral-400">Loading workout…</p>
  if (error || !s) return <div className="space-y-3">{back}<p role="alert" className="card text-amber-400">{error?.message || 'Workout not found.'}</p></div>

  const today = localDate()
  const state = stateOf(s, today)
  const logged = s.exercise_logs.length > 0
  const active = isClient && s.status === 'scheduled' && startOf(s) <= today && logged
  const isDone = (item) => ticks[item.id] ?? item.done
  const count = s.items.filter(isDone).length
  const feedback = one(s.session_feedback)
  const warm = s.items.filter((i) => i.data.section !== 'main')
  const main = s.items.filter((i) => i.data.section === 'main')
  const number = (item) => s.items.indexOf(item) + 1

  function toggle(item, done) {
    setTicks((t) => ({ ...t, [item.id]: done }))
    setMessage('')
    queue(async () => {
      const { error } = await supabase.rpc('set_exercise_done', { log_id: item.id, done })
      if (error) { setTicks((t) => ({ ...t, [item.id]: !done })); setMessage(`Not saved: ${error.message}`) }
    })
  }

  async function submit() {
    if (count < s.items.length && !window.confirm(`You have completed ${count} of ${s.items.length} exercises. Submit anyway?`)) return
    setBusy(true)
    await flush()
    const { error } = await supabase.rpc('complete_workout', { sid: id })
    if (error) setMessage(error.message)
    else { await reload(); window.scrollTo(0, 0) }
    setBusy(false)
  }

  const group = (title, items) => items.length > 0 && (
    <section className="space-y-3">
      {warm.length > 0 && main.length > 0 && <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">{title}</h2>}
      <ul className="space-y-3">{items.map((item) => <ExerciseBlock key={item.id} number={number(item)} data={item.data} done={logged ? isDone(item) : undefined} onToggle={active ? (done) => toggle(item, done) : undefined} />)}</ul>
    </section>
  )

  return (
    <div className="max-w-lg space-y-4">
      {back}
      <div>
        <h1 className="text-2xl font-bold">{sessionName(s)}</h1>
        <p className="text-sm text-neutral-400">{s.week_start ? weekRange(s.week_start) : niceDate(s.scheduled_date)} · {stateLabel[state]}</p>
      </div>
      {s.status === 'completed' && <p className="card border-lime-400/60">✓ Workout completed on {new Date(s.completed_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</p>}
      {s.status === 'completed' && isClient && !feedback && <FeedbackForm sessionId={id} onDone={async () => { await reload(); window.scrollTo(0, 0) }} />}
      {s.status === 'completed' && feedback && <FeedbackSummary feedback={feedback} heading={isClient ? 'Your feedback' : 'Client feedback'} canReview={!isClient} onChanged={reload} />}
      {s.status === 'completed' && !isClient && !feedback && <p className="card text-sm text-amber-400">No feedback submitted yet.</p>}
      {state === 'upcoming' && <p className="card text-sm">Preview only. This opens on {niceDate(startOf(s))}.</p>}
      {state === 'missed' && isClient && <p className="card text-sm text-amber-400">This week has passed, so this workout can no longer be started.</p>}
      {s.notes && <p className="card whitespace-pre-wrap text-sm"><b>Session notes</b><br />{s.notes}</p>}
      {!s.items.length && <p className="card text-neutral-400">No exercises in this workout yet.</p>}
      {group('Warm-up', warm)}
      {group('Main', main)}
      {message && <p role="alert" className="text-amber-400">{message}</p>}
      {active && <div className="sticky bottom-0 bg-neutral-950 py-3">
        <p className="mb-2 text-sm text-neutral-400">{count} of {s.items.length} done</p>
        <button className="btn w-full !py-4 text-lg" disabled={busy || count === 0} onClick={submit}>{busy ? 'Submitting…' : 'SUBMIT WORKOUT'}</button>
      </div>}
      {isClient && s.status === 'completed' && <Link className="btn inline-block" to="/client">Back to home</Link>}
    </div>
  )
}

export default function Workout({ isClient = false }) {
  const { id } = useParams()
  return <View key={id} id={id} isClient={isClient} />
}
