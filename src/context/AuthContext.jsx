import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined) // undefined = still checking
  const [result, setResult] = useState({ userId: null, profile: null, error: null })

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    supabase.from('profiles').select('*').eq('id', userId).single().then(({ data, error }) => {
      if (!cancelled) setResult({ userId, profile: data, error })
    })
    return () => { cancelled = true }
  }, [userId])

  const current = result.userId === userId
  const value = {
    session,
    profile: userId && current ? result.profile : null,
    profileError: userId && current ? result.error : null,
    loading: session === undefined || Boolean(userId && !current),
    signOut: () => supabase.auth.signOut(),
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
