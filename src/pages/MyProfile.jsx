import { Link } from 'react-router-dom'
import Avatar from '../components/Avatar'
import ClientDetails from '../components/ClientDetails'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'
import { useAuth } from '../context/AuthContext'

export default function MyProfile() {
  const { profile } = useAuth()
  const { data, error, loading } = useQuery(() => supabase.from('clients').select('*').eq('profile_id', profile.id).maybeSingle(), [profile.id])
  if (loading) return <p className="text-neutral-400">Loading…</p>
  if (error || !data) return <p className="card">{error?.message || "Your account isn't linked to a coaching profile yet."}</p>
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3"><Avatar name={data.full_name} path={data.photo_path} size="h-16 w-16" /><h1 className="text-2xl font-bold">{data.full_name}</h1></div>
      <ClientDetails client={data} />
      <p className="text-sm text-neutral-400">Something wrong here? Ask your coach to update it.</p>
      <Link className="text-lime-400 underline" to="/set-password">Change password</Link>
    </div>
  )
}
