import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export const homeFor = (role) => (role === 'coach' ? '/coach' : '/client')

// Controls which screens a role sees. The real data security is in the database (RLS).
export default function ProtectedRoute({ role, children }) {
  const { session, profile, profileError, loading, signOut } = useAuth()
  if (loading) return <p className="p-8 text-neutral-400">Loading…</p>
  if (!session) return <Navigate to="/login" replace />
  if (profileError || !profile)
    return (
      <div className="p-8 space-y-4">
        <p>We couldn't load your account. Check that the database script has been run.</p>
        <p className="text-sm text-neutral-400">{profileError?.message}</p>
        <button className="btn" onClick={signOut}>Sign out</button>
      </div>
    )
  if (profile.role !== role) return <Navigate to={homeFor(profile.role)} replace />
  return children
}
