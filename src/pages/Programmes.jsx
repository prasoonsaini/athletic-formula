import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Field from '../components/Field'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

const filters = [['all', 'All'], ['active', 'Active'], ['draft', 'Drafts'], ['templates', 'Templates'], ['past', 'Past']]
const dayOptions = [0, 1, 2, 3, 4, 5, 6, 7]

export default function Programmes() {
  const [params] = useSearchParams()
  const preset = params.get('client') ?? ''
  const programmes = useQuery(() => supabase.from('programmes').select('id, name, status, client_id, clients(full_name), programme_weeks(count)').order('created_at', { ascending: false }))
  const clients = useQuery(() => supabase.from('clients').select('id, full_name').eq('status', 'active').order('full_name'))
  const [creating, setCreating] = useState(Boolean(preset))
  const [form, setForm] = useState({ name: '', client_id: preset, description: '' })
  const [weeksText, setWeeksText] = useState('4')
  const [same, setSame] = useState(3)
  const [custom, setCustom] = useState({}) // week index -> days, where the coach changed one week
  const [filter, setFilter] = useState('all')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const bind = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) })
  const weekCount = Math.min(52, Math.max(1, parseInt(weeksText, 10) || 1))
  const daysFor = (i) => custom[i] ?? same

  async function create(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const made = await supabase.from('programmes').insert({ name: form.name.trim(), client_id: form.client_id || null, description: form.description || null }).select('id').single()
    if (made.error) { setError(made.error.message); setBusy(false); return }
    const fail = async (message) => { await supabase.from('programmes').delete().eq('id', made.data.id); setError(message); setBusy(false) }
    const weeks = await supabase.from('programme_weeks').insert(Array.from({ length: weekCount }, (_, i) => ({ programme_id: made.data.id, week_number: i + 1 }))).select('id, week_number')
    if (weeks.error) return fail(weeks.error.message)
    const days = weeks.data.flatMap((w) => Array.from({ length: daysFor(w.week_number - 1) }, (_, j) => ({ week_id: w.id, day_number: j + 1, title: '' })))
    if (days.length) {
      const added = await supabase.from('training_days').insert(days)
      if (added.error) return fail(added.error.message)
    }
    navigate(`/coach/programmes/${made.data.id}`)
  }

  const shown = programmes.data?.filter((p) => filter === 'all' || (filter === 'templates' ? !p.client_id : filter === 'past' ? p.client_id && ['completed', 'archived'].includes(p.status) : p.client_id && p.status === filter))

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Programmes</h1>
        {!creating && <button className="btn" onClick={() => setCreating(true)}>New programme</button>}
      </div>
      {creating && <form onSubmit={create} className="card space-y-4">
        <h2 className="font-semibold">New programme</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Programme name" required pattern=".*\S.*" {...bind('name')} />
          <label className="text-sm">Client<select className="input" {...bind('client_id')}><option value="">Template (no client)</option>{clients.data?.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select></label>
          <label className="text-sm">Number of weeks<input className="input" type="number" min="1" max="52" required value={weeksText} onChange={(e) => setWeeksText(e.target.value)} /></label>
          <label className="text-sm">Training days per week
            <select className="input" value={same} onChange={(e) => { setSame(Number(e.target.value)); setCustom({}) }}>{dayOptions.map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </label>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer text-neutral-400">Different number of days in some weeks?</summary>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Array.from({ length: weekCount }, (_, i) => (
              <label key={i} className="text-xs text-neutral-400">Week {i + 1}
                <select className="input text-white" aria-label={`Days in week ${i + 1}`} value={daysFor(i)} onChange={(e) => setCustom({ ...custom, [i]: Number(e.target.value) })}>{dayOptions.map((n) => <option key={n} value={n}>{n} {n === 1 ? 'day' : 'days'}</option>)}</select>
              </label>
            ))}
          </div>
        </details>
        <Field label="Description (optional)" {...bind('description')} />
        {error && <p role="alert" className="text-sm text-amber-400">{error}</p>}
        <div className="flex gap-2"><button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create and build'}</button><button type="button" className="btn-ghost" onClick={() => setCreating(false)}>Cancel</button></div>
      </form>}
      <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Filter programmes">
        {filters.map(([k, label]) => <button key={k} aria-pressed={filter === k} className={`${filter === k ? 'btn' : 'btn-ghost'} whitespace-nowrap !py-1`} onClick={() => setFilter(k)}>{label}</button>)}
      </div>
      <section className="card">
        {programmes.error ? <p role="alert" className="text-amber-400">{programmes.error.message}</p>
          : programmes.loading ? <p className="text-neutral-400">Loading…</p>
          : !shown.length ? <p className="text-neutral-400">No programmes here yet.</p>
          : <ul className="divide-y divide-neutral-800">{shown.map((p) => <li key={p.id}>
              <Link to={`/coach/programmes/${p.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-lime-400">
                <span className="min-w-0"><span className="block truncate">{p.name}</span><span className="block text-sm text-neutral-400">{p.clients?.full_name ?? 'Template'} · {p.programme_weeks?.[0]?.count ?? 0} weeks</span></span>
                <span className="shrink-0 text-sm text-neutral-400">{p.client_id ? (p.status === 'active' ? 'live' : p.status) : 'template'}</span>
              </Link></li>)}</ul>}
      </section>
    </div>
  )
}
