import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { AuthUser } from '../lib/api'
import { fetchBootstrap, logoutRequest, meRequest } from '../lib/api'

type AuthContextValue = {
  user: AuthUser | null
  ready: boolean
  refresh: () => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [ready, setReady] = useState(false)

  const refresh = useCallback(async () => {
    await fetchBootstrap()
    const payload = await meRequest()
    if (payload.authenticated && payload.user) {
      setUser(payload.user)
    } else {
      setUser(null)
    }
    setReady(true)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const logout = useCallback(async () => {
    await logoutRequest()
    setUser(null)
    await fetchBootstrap()
  }, [])

  const value = useMemo(() => ({ user, ready, refresh, logout }), [user, ready, refresh, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
