import { Link } from 'react-router-dom'
import PushToggle from '../components/PushToggle'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

const ago = (ts) => {
  const m = Math.round((Date.now() - new Date(ts)) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 1440) return `${Math.round(m / 60)} h ago`
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export default function Notifications() {
  const { data, error, loading, reload } = useQuery(() => supabase.from('notifications').select('id, title, body, link, created_at, read_at').order('created_at', { ascending: false }).limit(50))

  async function markAll() {
    await supabase.rpc('mark_notifications_read')
    window.dispatchEvent(new Event('notifications-changed'))
    reload()
  }

  if (loading) return <p className="text-neutral-400">Loading…</p>
  if (error) return <p role="alert" className="text-amber-400">{error.message}</p>
  const unread = data.filter((n) => !n.read_at).length
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Notifications</h1>
        {unread > 0 && <button className="btn-ghost !py-1" onClick={markAll}>Mark all read</button>}
      </div>
      <PushToggle />
      {!data.length ? <p className="card text-neutral-400">Nothing yet. You will see new weeks and workout reminders here.</p>
        : <ul className="space-y-2">{data.map((n) => (
            <li key={n.id}>
              <Link to={n.link || '/client'} onClick={() => { supabase.rpc('mark_notifications_read', { ids: [n.id] }).then(() => window.dispatchEvent(new Event('notifications-changed'))) }}
                className={`card block ${n.read_at ? '' : 'border-lime-400/60'}`}>
                <span className="flex items-baseline justify-between gap-3"><span className="font-semibold">{n.title}</span><span className="shrink-0 text-xs text-neutral-500">{ago(n.created_at)}</span></span>
                {n.body && <span className="mt-1 block text-sm text-neutral-400">{n.body}</span>}
              </Link>
            </li>))}
        </ul>}
    </div>
  )
}
