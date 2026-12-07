import { Link } from 'react-router-dom'
import SessionList from '../components/SessionList'
import WeekProgress from '../components/WeekProgress'
import { supabase, localDate } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'
import { useAuth } from '../context/AuthContext'
import { one } from '../lib/adherence'
import { sessionFields } from '../lib/useAdherence'
import { exerciseCount, sessionName, stateOf } from '../lib/sessions'
import { weekRange } from '../lib/dates'

const withDay = `${sessionFields}, training_days(prescribed_exercises(id))`

export default function ClientDashboard() {
  const { profile } = useAuth()
  const today = localDate()
  const me = useQuery(() => supabase.from('clients').select('id, full_name').eq('profile_id', profile.id).maybeSingle(), [profile.id])
  const week = useQuery(() => supabase.from('workout_sessions').select(withDay).gte('week_start', localDate(-6)).lte('week_start', today).order('week_start').order('day_number'))
  const missed = useQuery(() => supabase.from('workout_sessions').select(sessionFields).eq('status', 'scheduled').gte('week_start', localDate(-19)).lt('week_start', localDate(-6)).order('week_start').order('day_number'))
  const later = useQuery(() => supabase.from('workout_sessions').select(sessionFields).eq('status', 'scheduled').gt('week_start', today).order('week_start').order('day_number').limit(14))
  const done = useQuery(() => supabase.from('workout_sessions').select(`${sessionFields}, session_feedback(id)`).eq('status', 'completed').order('completed_at', { ascending: false }).limit(10))
  const all = [me, week, missed, later, done]

  if (all.some((q) => q.loading)) return <p className="text-neutral-400">Loading…</p>
  const error = all.find((q) => q.error)?.error
  if (error) return <p role="alert" className="text-amber-400">{error.message}</p>
  if (!me.data) return <p className="card">Your account isn't linked to a coaching profile yet. Ask your coach to add the email you signed up with.</p>

  const needFeedback = done.data.filter((s) => !one(s.session_feedback))
  const next = week.data.find((s) => stateOf(s, today) === 'todo')
  const left = week.data.filter((s) => stateOf(s, today) === 'todo').length
  const stillToDo = missed.data.filter((s) => stateOf(s, today) === 'missed')
  const weekStart = week.data[0]?.week_start
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Hi, {me.data.full_name.split(' ')[0]}</h1>
      {needFeedback.length > 0 && <section className="card space-y-1 border-lime-400/60">
        <h2 className="font-semibold">Feedback needed</h2>
        {needFeedback.slice(0, 3).map((s) => <Link key={s.id} className="block text-lime-400 underline" to={`/client/workout/${s.id}`}>How did {sessionName(s)} go?</Link>)}
      </section>}
      <section className="card space-y-3">
        {next ? <>
          <p className="text-sm text-neutral-400">Up next · {left} left this week</p>
          <p className="text-xl font-semibold">{sessionName(next, { week: false })}</p>
          {exerciseCount(next) > 0
            ? <Link className="btn block !py-4 text-center text-lg" to={`/client/workout/${next.id}`}>START WORKOUT</Link>
            : <p className="text-sm text-amber-400">Your coach is still adding exercises to this day.</p>}
        </> : <>
          <p className="text-xl font-semibold">{week.data.length ? "You're done for this week" : 'Nothing scheduled this week'}</p>
          {week.data.length > 0 && <p className="text-sm text-neutral-400">Nice work. Your next workout appears on the next programme week.</p>}
        </>}
      </section>
      {week.data.length > 0 && <section className="card">
        <div className="flex items-baseline justify-between"><h2 className="font-semibold">This week</h2><span className="text-sm text-neutral-400">{weekRange(weekStart)}</span></div>
        <WeekProgress sessions={week.data} base="/client/workout" today={today} />
      </section>}
      {stillToDo.length > 0 && <SessionList title="Still to do" sessions={stillToDo} base="/client/workout" />}
      {later.data.length > 0 && <details className="card">
        <summary className="cursor-pointer font-semibold">Coming up</summary>
        <div className="-mx-4 mt-2"><SessionList title="" sessions={later.data} base="/client/workout" bare /></div>
      </details>}
      <Link className="block text-lime-400 underline" to="/client/history">Training history</Link>
    </div>
  )
}
