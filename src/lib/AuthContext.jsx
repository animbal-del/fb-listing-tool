import { createContext, useContext, useEffect, useState } from 'react'
import { dennerSupabase } from '../lib/dennerSupabase'

// Auth is handled via Denner's Supabase so that admin-role RLS policies
// on inventory tables resolve correctly via auth.uid() → profiles.role
const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let settled = false
    const finish = (session) => {
      setUser(session?.user ?? null)
      if (!settled) { settled = true; setLoading(false) }
    }

    // getSession() refreshes an expired token before resolving. If that refresh or the
    // cross-tab auth lock hangs, the app used to sit on a spinner forever — so never
    // wait more than 8s, and treat an error as "signed out" (login page) instead.
    const timeout = setTimeout(() => {
      if (!settled) {
        console.warn('[auth] getSession timed out; showing login')
        finish(null)
      }
    }, 8000)

    dennerSupabase.auth.getSession()
      .then(({ data: { session } }) => finish(session))
      .catch((err) => { console.error('[auth] getSession failed', err); finish(null) })

    const { data: { subscription } } = dennerSupabase.auth.onAuthStateChange((_event, session) => {
      finish(session)
    })
    return () => { clearTimeout(timeout); subscription.unsubscribe() }
  }, [])

  const signIn  = (email, password) => dennerSupabase.auth.signInWithPassword({ email, password })
  const signOut = () => dennerSupabase.auth.signOut()

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
