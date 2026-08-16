/**
 * The API token, kept in localStorage so a refresh does not log you out.
 *
 * There is no login screen: the assignment allows predefined tokens, so the
 * account switcher in the header sets this directly.
 */

const STORAGE_KEY = 'calorie-tracker-token'

export type DemoAccount = { label: string; token: string }

/** Accounts offered in the switcher, from VITE_DEMO_TOKENS ("label:token,..."). */
export function demoAccounts(): DemoAccount[] {
  const raw = import.meta.env.VITE_DEMO_TOKENS ?? ''
  return raw
    .split(',')
    .map((pair) => {
      const separator = pair.lastIndexOf(':')
      if (separator === -1) return null
      const label = pair.slice(0, separator).trim()
      const token = pair.slice(separator + 1).trim()
      return label && token ? { label, token } : null
    })
    .filter((account): account is DemoAccount => account !== null)
}

export function getToken(): string {
  return localStorage.getItem(STORAGE_KEY) ?? demoAccounts()[0]?.token ?? ''
}

export function setToken(token: string): void {
  localStorage.setItem(STORAGE_KEY, token.trim())
}

/**
 * Sign out. Stores an empty string rather than removing the key: a missing key
 * falls back to the first demo account, which would sign the user straight
 * back in.
 */
export function clearToken(): void {
  localStorage.setItem(STORAGE_KEY, '')
}
