import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { flush } from '../lib/saveQueue'

// Less common actions, tucked away: reuse as a new block, end, archive, delete
export default function ProgrammeOptions({ programme: p, clients, act }) {
  const [name, setName] = useState(`${p.name} (copy)`)
  const [client, setClient] = useState(p.client_id ?? '')
  const navigate = useNavigate()

  const copy = () => act(async () => {
    await flush()
    const r = await supabase.rpc('copy_programme', { source: p.id, new_name: name.trim() || p.name, for_client: client || null })
    if (!r.error) navigate(`/coach/programmes/${r.data}`)
    return r
  })
  const setStatus = (status, question) => window.confirm(question) && act(() => supabase.from('programmes').update({ status }).eq('id', p.id))
  async function remove() {
    if (!window.confirm(`Permanently delete "${p.name}"?`)) return
    const { error } = await supabase.from('programmes').delete().eq('id', p.id)
    if (error) act(async () => ({ error }))
    else navigate('/coach/programmes')
  }

  return (
    <details className="card">
      <summary className="cursor-pointer font-semibold">Programme options</summary>
      <div className="mt-4 space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">New block name<input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="text-sm">For<select className="input" value={client} onChange={(e) => setClient(e.target.value)}><option value="">Template (no client)</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select></label>
          <button className="btn-ghost" onClick={copy}>Create copy</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {p.status === 'active' && <button className="btn-ghost" onClick={() => setStatus('completed', 'End this block? Open workouts will be removed; history is kept.')}>End block</button>}
          {p.status === 'completed' && <button className="btn-ghost" onClick={() => setStatus('archived', 'Archive this block?')}>Archive</button>}
          {p.status === 'draft' && <button className="btn-ghost text-red-400" onClick={remove}>Delete programme</button>}
        </div>
      </div>
    </details>
  )
}
