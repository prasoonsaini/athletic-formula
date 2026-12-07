import Logo from '../components/Logo'
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { homeFor } from '../components/ProtectedRoute'

export default function Login() {
  const { session, profile, loading, profileError, signOut } = useAuth()
  const [isSignUp, setIsSignUp] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  if (!loading && session && profile) return <Navigate to={homeFor(profile.role)} replace />

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  async function forgot() {
    if (!form.email) return setMessage('Type your email first, then press "Forgot password".')
    const { error } = await supabase.auth.resetPasswordForEmail(form.email, { redirectTo: `${window.location.origin}/set-password` })
    setMessage(error ? error.message : 'If that account exists, a reset link has been emailed.')
  }

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    const { email, password, name } = form
    const { data, error } = isSignUp
      ? await supabase.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: window.location.origin } })
      : await supabase.auth.signInWithPassword({ email, password })
    if (error) setMessage(error.message)
    else if (isSignUp && !data.session) setMessage('Check your email to confirm your account, then sign in.')
    setBusy(false)
  }

  return (
    <div className="min-h-screen grid place-items-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4">
        <h1 className="flex justify-center pb-2"><Logo variant="full" className="h-32" /></h1>
        <p className="text-neutral-400 text-sm">{isSignUp ? 'Clients: use the email your coach registered for you.' : 'Sign in to your account.'}</p>
        {isSignUp && <label className="block text-sm">Full name<input className="input" required value={form.name} onChange={set('name')} /></label>}
        <label className="block text-sm">Email<input className="input" type="email" autoComplete="email" required value={form.email} onChange={set('email')} /></label>
        <label className="block text-sm">Password<input className="input" type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} minLength={8} required value={form.password} onChange={set('password')} /></label>
        {(message || profileError) && <p role="alert" className="text-sm text-amber-400">{message || profileError.message}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="text-sm text-neutral-400 underline" onClick={() => { setIsSignUp(!isSignUp); setMessage('') }}>
          {isSignUp ? 'I already have an account' : 'New client? Create your account'}
        </button>
        {!isSignUp && <button type="button" className="block text-sm text-neutral-400 underline" onClick={forgot}>Forgot password?</button>}
        {session && profileError && <button type="button" className="block text-sm underline" onClick={signOut}>Sign out</button>}
      </form>
    </div>
  )
}
