import { createContext, useContext } from 'react'
import type { User } from './types'

export type CurrentUserValue = {
  user: User | null
  loading: boolean
  error: string | null
  token: string
  switchAccount: (token: string) => void
  signOut: () => void
  reload: () => void
}

export const CurrentUserContext = createContext<CurrentUserValue | null>(null)

export function useCurrentUser(): CurrentUserValue {
  const value = useContext(CurrentUserContext)
  if (!value) throw new Error('useCurrentUser must be used inside CurrentUserProvider')
  return value
}
