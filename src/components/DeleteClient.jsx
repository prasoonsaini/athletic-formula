import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function DeleteClient({ client }) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  async function remove(e) {
    e.preventDefault()
    setBusy(true)
    // Photos must be removed while the client record still exists
    const files = await supabase.storage.from('client-photos').list(client.id)
    let failure = files.error
    if (!failure && files.data.length) failure = (await supabase.storage.from('client-photos').remove(files.data.map((f) => `${client.id}/${f.name}`))).error
    if (!failure) failure = (await supabase.rpc('delete_client', { cid: client.id })).error
    if (failure) { setError(failure.message); setBusy(false) }
    else navigate('/coach/clients', { replace: true })
  }

  return (
    <section className="card border-red-900 space-y-3">
      <h2 className="font-semibold text-red-400">Delete client</h2>
      {!open ? <button className="btn-ghost text-red-400" onClick={() => setOpen(true)}>Delete this client…</button> : (
        <form onSubmit={remove} className="space-y-3">
          <p className="text-sm">This permanently removes their profile, notes, programmes, workout history, feedback and login. It cannot be undone. To keep the history, edit the client and set status to inactive instead.</p>
          <label className="block text-sm">Type <b>{client.full_name}</b> to confirm<input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
          {error && <p role="alert" className="text-sm text-amber-400">{error}</p>}
          <div className="flex gap-2">
            <button className="rounded-md bg-red-600 px-4 py-2 font-semibold disabled:opacity-40" disabled={busy || typed.trim() !== client.full_name.trim()}>{busy ? 'Deleting…' : 'Delete permanently'}</button>
            <button type="button" className="btn-ghost" onClick={() => { setOpen(false); setTyped('') }}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  )
}
