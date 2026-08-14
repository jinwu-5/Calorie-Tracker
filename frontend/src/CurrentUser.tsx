import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { api, ApiError } from './api'
import { getToken, setToken as storeToken } from './auth'
import { CurrentUserContext } from './currentUserContext'
import type { User } from './types'

export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [token, setTokenState] = useState(getToken)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    let cancelled = false
    setLoading(true)
    setError(null)

    api
      .get<User>('/api/me')
      .then((result) => {
        if (!cancelled) setUser(result)
      })
      .catch((err: ApiError) => {
        if (cancelled) return
        setUser(null)
        setError(
          err.status === 401 ? 'That token was rejected. Pick another account.' : err.message,
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  // Reruns on token change, because getToken() is read inside the request.
  useEffect(() => load(), [load, token])

  const switchAccount = useCallback((next: string) => {
    storeToken(next)
    setTokenState(next.trim())
  }, [])

  return (
    <CurrentUserContext.Provider
      value={{ user, loading, error, token, switchAccount, reload: load }}
    >
      {children}
    </CurrentUserContext.Provider>
  )
}
