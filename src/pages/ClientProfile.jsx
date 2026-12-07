import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Avatar from '../components/Avatar'
import ClientForm from '../components/ClientForm'
import ClientDetails from '../components/ClientDetails'
import DeleteClient from '../components/DeleteClient'
import FeedbackSummary from '../components/FeedbackSummary'
import StatusBadge from '../components/StatusBadge'
import TrainingHistory, { Blocks } from '../components/TrainingHistory'
import WeekProgress from '../components/WeekProgress'
import { supabase, localDate } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'
import { useAdherence } from '../lib/useAdherence'
import { uploadFile, removeFile } from '../lib/files'
import { niceDate, weekRange } from '../lib/dates'
import { endOf, sessionName, startOf } from '../lib/sessions'

const tabs = [['overview', 'Overview'], ['training', 'Training'], ['feedback', 'Feedback'], ['notes', 'Notes']]

function PrivateNotes({ clientId }) {
  const { data, error, loading } = useQuery(() => supabase.from('client_private_notes').select('notes').eq('client_id', clientId).maybeSingle(), [clientId])
  const [draft, setDraft] = useState(null)
  const [message, setMessage] = useState('')
  const value = draft ?? data?.notes ?? ''

  async function save() {
    const { error } = await supabase.from('client_private_notes').upsert({ client_id: clientId, notes: value, updated_at: new Date().toISOString() })
    setMessage(error ? error.message : 'Saved.')
  }

  return (
    <section className="card space-y-2">
      <h2 className="font-semibold">Private notes <span className="text-sm font-normal text-neutral-400">(only you can see these)</span></h2>
      {error ? <p role="alert" className="text-amber-400">{error.message}</p> : <>
        <textarea className="input" rows={4} aria-label="Private notes" disabled={loading} value={value} onChange={(e) => { setDraft(e.target.value); setMessage('') }} />
        <button className="btn" disabled={loading || draft === null} onClick={save}>Save notes</button>
        <span role="status" className="ml-3 text-sm text-neutral-400">{message}</span>
      </>}
    </section>
  )
}

function Overview({ client, adh }) {
  const a = adh.result
  return (
    <>
      <ClientDetails client={client} />
      <section className="card space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Adherence (last 14 days)</h2>
          {a && <StatusBadge status={a.status} />}
        </div>
        {adh.error ? <p role="alert" className="text-amber-400">{adh.error.message}</p> : !a ? <p className="text-neutral-400">Loading…</p> : <>
          <p className="text-sm text-neutral-400">{a.completion === null ? 'No finished or missed workouts yet.' : `${a.completion}% of workouts completed`}</p>
          {a.reasons.length > 0 && <ul className="list-disc pl-5 text-sm">{a.reasons.map((r) => <li key={r.text}>{r.text}</li>)}</ul>}
          {a.notes.length > 0 && <ul className="list-disc pl-5 text-sm text-neutral-400">{a.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </>}
      </section>
    </>
  )
}

function Training({ client, adh }) {
  const today = localDate()
  const current = adh.sessions.filter((s) => startOf(s) <= today && endOf(s) >= today)
  const weekStart = current[0]?.week_start
  return (
    <>
      <Link className="btn inline-block" to={`/coach/programmes?client=${client.id}`}>New programme for {client.full_name.split(' ')[0]}</Link>
      <section className="card">
        <div className="mb-1 flex items-baseline justify-between gap-3"><h2 className="font-semibold">This week</h2>{weekStart && <span className="text-sm text-neutral-400">Week {current[0].week_number} · {weekRange(weekStart)}</span>}</div>
        {!current.length ? <p className="text-neutral-400">Nothing scheduled this week.</p> : <WeekProgress sessions={current} base="/coach/sessions" today={today} />}
      </section>
      <Blocks clientId={client.id} forCoach />
      <TrainingHistory clientId={client.id} forCoach />
    </>
  )
}

function FeedbackTab({ clientId, onChanged }) {
  const { data, error, loading, reload } = useQuery(() => supabase.from('session_feedback').select('*, workout_sessions!inner(id, title, week_number, day_number, scheduled_date, client_id)').eq('workout_sessions.client_id', clientId).order('submitted_at', { ascending: false }).limit(30), [clientId])
  if (error) return <p role="alert" className="card text-amber-400">{error.message}</p>
  if (loading) return <p className="card text-neutral-400">Loading…</p>
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Client feedback</h2>
      {!data.length && <p className="card text-neutral-400">No feedback submitted yet.</p>}
      {data.map((f) => <FeedbackSummary key={f.id} feedback={f} canReview compact onChanged={async () => { await reload(); await onChanged() }}
        heading={`${sessionName(f.workout_sessions)} · ${niceDate(new Date(f.submitted_at).toLocaleDateString('en-CA'))}`} />)}
    </section>
  )
}

function Profile({ id }) {
  const { data: client, error, loading, reload } = useQuery(() => supabase.from('clients').select('*').eq('id', id).maybeSingle(), [id])
  const adh = useAdherence(id)
  const [tab, setTab] = useState('overview')
  const [editing, setEditing] = useState(false)
  const [photoMessage, setPhotoMessage] = useState('')

  if (loading) return <p className="text-neutral-400">Loading…</p>
  if (error || !client) return <p role="alert" className="text-amber-400">{error?.message || 'Client not found.'}</p>

  async function save(values) {
    const { error } = await supabase.from('clients').update(values).eq('id', id)
    if (error) return error
    await reload()
    setEditing(false)
  }

  async function changePhoto(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setPhotoMessage('Uploading…')
    try {
      const path = await uploadFile('client-photos', id, file, 5)
      const { error } = await supabase.from('clients').update({ photo_path: path }).eq('id', id)
      if (error) { await removeFile('client-photos', path); throw error }
      await removeFile('client-photos', client.photo_path)
      await reload()
      setPhotoMessage('')
    } catch (err) { setPhotoMessage(err.message) }
  }

  return (
    <div className="space-y-4">
      <Link to="/coach/clients" className="text-sm text-neutral-400">← All clients</Link>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={client.full_name} path={client.photo_path} size="h-16 w-16" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">{client.full_name}</h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-neutral-400">
            {adh.result && <StatusBadge status={adh.result.status} />}
            <span>{client.status} · {client.profile_id ? 'Account linked' : 'Not signed up'}</span>
          </p>
          <label className="cursor-pointer text-sm text-lime-400 underline">Change photo<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={changePhoto} /></label>
          <span role="status" className="ml-3 text-sm text-amber-400">{photoMessage}</span>
        </div>
        {!editing && <button className="btn" onClick={() => setEditing(true)}>Edit</button>}
      </div>
      {editing ? <ClientForm client={client} onSave={save} onCancel={() => setEditing(false)} /> : <>
        <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-neutral-800">
          {tabs.map(([key, label]) => (
            <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
              className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm ${tab === key ? 'border-lime-400 font-semibold text-white' : 'border-transparent text-neutral-400 hover:text-white'}`}>{label}</button>
          ))}
        </div>
        {tab === 'overview' && <Overview client={client} adh={adh} />}
        {tab === 'training' && (adh.loading ? <p className="text-neutral-400">Loading…</p> : <Training client={client} adh={adh} />)}
        {tab === 'feedback' && <FeedbackTab clientId={id} onChanged={adh.reload} />}
        {tab === 'notes' && <><PrivateNotes clientId={id} /><DeleteClient client={client} /></>}
      </>}
    </div>
  )
}

export default function ClientProfile() {
  const { id } = useParams()
  return <Profile key={id} id={id} />
}
