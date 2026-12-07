import { Link } from 'react-router-dom'
import FeedbackSummary from '../components/FeedbackSummary'
import SessionList from '../components/SessionList'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import { supabase, localDate } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'
import { assess, toAssessable } from '../lib/adherence'
import { sessionFields } from '../lib/useAdherence'
import { sessionName, stateOf } from '../lib/sessions'
import { niceDate } from '../lib/dates'

const head = { count: 'exact', head: true }
const order = { followup: 0, attention: 1, ontrack: 2, none: 3 }

export default function CoachDashboard() {
  const today = localDate()
  const clients = useQuery(() => supabase.from('clients').select('id, full_name, sport_objective, profile_id').eq('status', 'active').order('full_name'))
  const sessions = useQuery(() => supabase.from('workout_sessions').select(`${sessionFields}, client_id, clients(full_name), session_feedback(*)`).gte('week_start', localDate(-20)).lte('week_start', today).order('week_start', { ascending: false }).limit(1000))
  const programmes = useQuery(() => supabase.from('programmes').select('client_id').eq('status', 'active'))
  const recent = useQuery(() => supabase.from('workout_sessions').select(`${sessionFields}, clients(full_name)`).eq('status', 'completed').order('completed_at', { ascending: false }).limit(5))
  const done7 = useQuery(() => supabase.from('workout_sessions').select('*', head).eq('status', 'completed').gte('completed_at', new Date(Date.now() - 7 * 864e5).toISOString()))
  const feedback = useQuery(() => supabase.from('session_feedback').select('*, workout_sessions(id, title, week_number, day_number, scheduled_date, clients(full_name))').order('submitted_at', { ascending: false }).limit(3))
  const all = [clients, sessions, programmes, recent, done7, feedback]
  const error = all.find((q) => q.error)?.error

  if (error) return <p role="alert" className="text-amber-400">{error.message}</p>
  if (all.some((q) => q.loading)) return <p className="text-neutral-400">Loading…</p>

  const withProgramme = new Set(programmes.data.map((p) => p.client_id))
  const rows = clients.data.map((c) => ({
    ...c,
    ...assess({ sessions: toAssessable(sessions.data.filter((s) => s.client_id === c.id)), hasProgramme: withProgramme.has(c.id), today }),
  })).sort((a, b) => order[a.status] - order[b.status] || a.full_name.localeCompare(b.full_name))
  const flagged = rows.filter((r) => r.status === 'followup' || r.status === 'attention')
  const activeIds = new Set(clients.data.map((c) => c.id))
  const missed = sessions.data.filter((s) => activeIds.has(s.client_id) && stateOf(s, today) === 'missed')
    .map((s) => ({ ...s, client_name: s.clients?.full_name }))
  const refresh = async () => { await Promise.all([sessions.reload(), feedback.reload()]) }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Active clients" value={clients.data.length} />
        <StatCard label="Completed, last 7 days" value={done7.count} />
        <StatCard label="Missed, last 14 days" value={rows.reduce((n, r) => n + r.missedCount, 0)} />
        <StatCard label="Need attention" value={flagged.length} />
      </div>

      <section className="card">
        <h2 className="mb-2 font-semibold">Clients who need follow-up</h2>
        {!flagged.length ? <p className="text-neutral-400">No clients need follow-up right now.</p> : <ul className="divide-y divide-neutral-800">
          {flagged.map((c) => <li key={c.id} className="space-y-1 py-3">
            <div className="flex items-center justify-between gap-2"><Link className="font-semibold hover:text-lime-400" to={`/coach/clients/${c.id}`}>{c.full_name}</Link><StatusBadge status={c.status} /></div>
            <ul className="list-disc pl-5 text-sm text-neutral-300">{c.reasons.map((r) => <li key={r.text}>{r.text}</li>)}</ul>
          </li>)}
        </ul>}
      </section>

      {missed.length > 0 && <SessionList title="Missed workouts" sessions={missed} base="/coach/sessions" />}
      <SessionList title="Recent completions" base="/coach/sessions" empty="No completed workouts yet."
        sessions={recent.data.map((s) => ({ ...s, client_name: s.clients?.full_name }))} limit={5} />

      {feedback.data.length > 0 && <section className="space-y-2">
        <h2 className="font-semibold">Recent feedback</h2>
        {feedback.data.map((f) => <FeedbackSummary key={f.id} feedback={f} canReview compact onChanged={refresh}
          heading={`${f.workout_sessions?.clients?.full_name ?? 'Client'} · ${f.workout_sessions ? sessionName(f.workout_sessions) : ''} · ${niceDate(new Date(f.submitted_at).toLocaleDateString('en-CA'))}`} />)}
      </section>}

      <section className="card">
        <h2 className="mb-2 font-semibold">Clients</h2>
        {!rows.length ? <p className="text-neutral-400">No clients yet. <Link className="text-lime-400 underline" to="/coach/clients">Add your first client</Link></p>
          : <ul className="divide-y divide-neutral-800">
              {rows.map((c) => (
                <li key={c.id}>
                  <Link to={`/coach/clients/${c.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-lime-400">
                    <span className="min-w-0"><span className="block truncate">{c.full_name}</span><span className="block truncate text-sm text-neutral-400">{c.sport_objective}{c.completion !== null && ` · ${c.completion}% completed`}{!c.profile_id && ' · not signed up'}</span></span>
                    <StatusBadge status={c.status} />
                  </Link>
                </li>
              ))}
            </ul>}
      </section>
    </div>
  )
}
