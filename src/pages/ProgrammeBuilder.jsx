import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AssignBar from '../components/AssignBar'
import DayEditor from '../components/DayEditor'
import ProgrammeOptions from '../components/ProgrammeOptions'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'
import { flush } from '../lib/saveQueue'
import { addDays, niceDate, weekRange } from '../lib/dates'

const shape = '*, clients(full_name), programme_weeks(*, training_days(*, prescribed_exercises(*, exercises(name, category, video_url, video_path))))'
const statusText = { draft: 'draft', active: 'live', completed: 'completed', archived: 'archived' }

function Builder({ id }) {
  const programme = useQuery(() => supabase.from('programmes').select(shape).eq('id', id).maybeSingle(), [id])
  const library = useQuery(() => supabase.from('exercises').select('id, name, category').eq('is_archived', false).order('name'))
  const clients = useQuery(() => supabase.from('clients').select('id, full_name').eq('status', 'active').order('full_name'))
  const [weekId, setWeekId] = useState(null)
  const [open, setOpen] = useState(null) // a day id, or 'none' when the person closed them all
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const p = programme.data

  if (programme.loading || library.loading || clients.loading) return <p className="text-neutral-400">Loading…</p>
  const loadError = programme.error || library.error || clients.error
  if (loadError || !p) return <p role="alert" className="text-amber-400">{loadError?.message || 'Programme not found.'}</p>

  const weeks = [...p.programme_weeks].sort((a, b) => a.week_number - b.week_number)
  const weekIndex = Math.max(0, weeks.findIndex((w) => w.id === weekId))
  const week = weeks[weekIndex]
  const days = week ? [...week.training_days].sort((a, b) => a.day_number - b.day_number) : []
  const openId = open === 'none' ? null : open ?? days[0]?.id
  const locked = p.status === 'completed' || p.status === 'archived'
  const totalDays = weeks.reduce((n, w) => n + w.training_days.length, 0)

  // Run a change, show any error, then refresh
  async function act(change) {
    if (busy) return
    setBusy(true)
    await flush()
    const result = await change()
    setError(result?.error?.message ?? '')
    await Promise.all([programme.reload(), library.reload()])
    setBusy(false)
    return result
  }

  const addWeek = () => act(async () => {
    const r = await supabase.from('programme_weeks').insert({ programme_id: id, week_number: (weeks.at(-1)?.week_number ?? 0) + 1 }).select('id').single()
    if (!r.error) { setWeekId(r.data.id); setOpen(null) }
    return r
  })

  const duplicateWeek = () => act(async () => {
    const r = await supabase.rpc('copy_week', { source_week: week.id })
    if (!r.error) { setWeekId(r.data); setOpen(null) }
    return r
  })

  function changeDays(n) {
    if (n < days.length) {
      const removing = days.slice(n)
      const filled = removing.filter((d) => d.prescribed_exercises.length)
      if (filled.length && !window.confirm(`This removes ${removing.length} day${removing.length === 1 ? '' : 's'} from the end, including ${filled.length} with exercises. Continue?`)) return
    }
    act(() => supabase.rpc('set_week_days', { wid: week.id, n }))
  }

  const addDay = () => act(async () => {
    const r = await supabase.rpc('set_week_days', { wid: week.id, n: days.length + 1 })
    if (!r.error) setOpen('pending-new')
    return r
  })

  const range = p.start_date && week ? weekRange(addDays(p.start_date, 7 * weekIndex)) : null
  return (
    <div className="space-y-5">
      <Link to="/coach/programmes" className="text-sm text-neutral-400">← All programmes</Link>
      <div>
        <h1 className="text-2xl font-bold">{p.name}</h1>
        <p className="text-sm text-neutral-400">{p.clients?.full_name ?? 'Template'} · {p.client_id ? statusText[p.status] : 'reusable'}{p.start_date && ` · starts ${niceDate(p.start_date)}`}</p>
        {p.description && <p className="mt-1 whitespace-pre-wrap text-sm">{p.description}</p>}
      </div>
      {p.status === 'draft' && p.client_id && <AssignBar programme={p} totalDays={totalDays} act={act} />}
      {locked && <p className="card text-sm">This is a past block, so it is read-only. Use Programme options to create a copy and build on it.</p>}
      {p.status === 'active' && <p className="text-sm text-neutral-400">This block is live. Changes show up for the client straight away.</p>}
      {error && <p role="alert" className="text-amber-400">{error}</p>}

      <div className="flex gap-2 overflow-x-auto pb-1">
        {weeks.map((w, i) => <button key={w.id} aria-pressed={i === weekIndex} className={`${i === weekIndex ? 'btn' : 'btn-ghost'} whitespace-nowrap`} onClick={() => { setWeekId(w.id); setOpen(null) }}>Week {i + 1}</button>)}
        {!locked && <button className="btn-ghost whitespace-nowrap" disabled={busy} onClick={addWeek}>+ Week</button>}
      </div>

      {week && <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-semibold">Week {weekIndex + 1}</h2>{range && <p className="text-sm text-neutral-400">{range}</p>}</div>
          {!locked && <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-neutral-400">Days this week
              <select className="input !mt-0 !w-auto !py-1" aria-label="Days this week" value={days.length} disabled={busy} onChange={(e) => changeDays(Number(e.target.value))}>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <button className="btn-ghost" disabled={busy} onClick={duplicateWeek}>Duplicate week</button>
            <button className="btn-ghost text-red-400" disabled={busy} onClick={() => window.confirm('Delete this whole week?') && act(() => supabase.from('programme_weeks').delete().eq('id', week.id))}>Delete week</button>
          </div>}
        </div>
        <div className="space-y-3">
          {days.map((d) => <DayEditor key={d.id} day={d} weeks={weeks} weekIndex={weekIndex} library={library.data} locked={locked}
            open={openId === d.id || (open === 'pending-new' && d.id === days.at(-1).id)} onOpen={(i) => setOpen(i)}
            onToggle={() => setOpen(openId === d.id && open !== 'pending-new' ? 'none' : d.id)} act={act} />)}
          {!days.length && <p className="card text-neutral-400">{locked ? 'No training days in this week.' : 'A rest week: no training days. Use "Days this week" or the button below to add some.'}</p>}
        </div>
        {!locked && days.length < 7 && <button className="btn-ghost w-full" disabled={busy} onClick={addDay}>+ Add day</button>}
      </>}
      {!week && !locked && <button className="btn" onClick={addWeek}>+ Add the first week</button>}
      <ProgrammeOptions key={p.status} programme={p} clients={clients.data} act={act} />
    </div>
  )
}

export default function ProgrammeBuilder() {
  const { id } = useParams()
  return <Builder key={id} id={id} />
}
