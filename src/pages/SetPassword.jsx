import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

// Used both for "change password" and for the link in a reset email.
export default function SetPassword() {
  const { session, loading } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (password !== confirm) return setMessage('The passwords do not match.')
    const { error } = await supabase.auth.updateUser({ password })
    setMessage(error ? error.message : 'Password updated.')
    if (!error) { setPassword(''); setConfirm('') }
  }

  if (loading) return <p className="p-8 text-neutral-400">Loading…</p>
  return (
    <div className="min-h-screen grid place-items-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4">
        <h1 className="text-2xl font-bold">Set a new password</h1>
        {!session ? <p>This link is invalid or has expired. Request a new one from the sign-in page.</p> : <>
          <label className="block text-sm">New password<input className="input" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <label className="block text-sm">Repeat password<input className="input" type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
          <p role="status" className="text-sm text-amber-400">{message}</p>
          <button className="btn w-full">Save password</button>
        </>}
        <Link to="/login" className="block text-sm underline text-neutral-400">{session ? 'Back to the app' : 'Back to sign in'}</Link>
      </form>
    </div>
  )
}
