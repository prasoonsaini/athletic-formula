import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Avatar from '../components/Avatar'
import ClientForm from '../components/ClientForm'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

export default function Clients() {
  const { data, error, loading } = useQuery(() => supabase.from('clients').select('id, full_name, email, sport_objective, status, profile_id, photo_path').order('full_name'))
  const [adding, setAdding] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('active')
  const navigate = useNavigate()

  async function create(values) {
    const { data, error } = await supabase.from('clients').insert(values).select('id').single()
    if (error) return error
    navigate(`/coach/clients/${data.id}`)
  }

  const shown = data?.filter((c) => (status === 'all' || c.status === status)
    && `${c.full_name} ${c.email} ${c.sport_objective ?? ''}`.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center gap-3">
        <h1 className="text-2xl font-bold">Clients</h1>
        {!adding && <button className="btn" onClick={() => setAdding(true)}>Add client</button>}
      </div>
      {adding ? <ClientForm onSave={create} onCancel={() => setAdding(false)} /> : (
        <>
          <div className="flex gap-2">
            <input className="input" aria-label="Search clients" placeholder="Search clients" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select className="input !w-32" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All</option>
            </select>
          </div>
          <section className="card">
            {error ? <p role="alert" className="text-amber-400">{error.message}</p>
              : loading ? <p className="text-neutral-400">Loading…</p>
              : !shown.length ? <p className="text-neutral-400">No clients found.</p>
              : <ul className="divide-y divide-neutral-800">
                  {shown.map((c) => (
                    <li key={c.id}>
                      <Link to={`/coach/clients/${c.id}`} className="flex items-center gap-3 py-3 hover:text-lime-400">
                        <Avatar name={c.full_name} path={c.photo_path} />
                        <span className="min-w-0 flex-1">{c.full_name}<span className="block truncate text-sm text-neutral-400">{c.sport_objective || c.email}</span></span>
                        <span className="text-xs text-neutral-400">{c.profile_id ? 'Account linked' : 'Not signed up'}</span>
                      </Link>
                    </li>
                  ))}
                </ul>}
          </section>
        </>
      )}
    </div>
  )
}
