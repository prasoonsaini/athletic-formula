import { useState } from 'react'
import Field from './Field'
import { localDate } from '../lib/supabase'

const fields = ['full_name', 'email', 'phone', 'age', 'start_date', 'status', 'sport_objective',
  'training_experience', 'current_goals', 'weekly_availability', 'injury_history']

export default function ClientForm({ client, onSave, onCancel }) {
  const [form, setForm] = useState(() => Object.fromEntries(fields.map((f) =>
    [f, client?.[f] ?? (f === 'start_date' ? localDate() : f === 'status' ? 'active' : '')])))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const bind = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) })

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    // Empty boxes are saved as "no value"
    const values = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, String(v).trim() || null]))
    const failure = await onSave(values)
    if (failure) {
      setError(failure.code === '23505' ? 'A client with this email already exists.' : failure.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="card grid gap-3 md:grid-cols-2">
      <Field label="Full name" required {...bind('full_name')} />
      <Field label="Email (used for their login)" type="email" required {...bind('email')} />
      <Field label="Phone" type="tel" {...bind('phone')} />
      <Field label="Age" type="number" min="5" max="100" {...bind('age')} />
      <Field label="Start date" type="date" required {...bind('start_date')} />
      <Field label="Status" options={['active', 'inactive']} {...bind('status')} />
      <Field label="Sport or training objective" {...bind('sport_objective')} />
      <Field label="Weekly training availability" placeholder="e.g. Mon, Wed, Fri evenings" {...bind('weekly_availability')} />
      <Field label="Training experience" area {...bind('training_experience')} />
      <Field label="Current goals" area {...bind('current_goals')} />
      <Field label="Injury history or limitations" area wide {...bind('injury_history')} />
      {error && <p role="alert" className="text-sm text-amber-400 md:col-span-2">{error}</p>}
      <div className="flex gap-2 md:col-span-2">
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save client'}</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
