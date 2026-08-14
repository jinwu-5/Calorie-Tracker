import { getToken } from './auth'

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

/** A field-level message from the backend's validation handler. */
export type FieldError = { field: string; message: string }

export class ApiError extends Error {
  status: number
  fieldErrors: FieldError[]

  constructor(status: number, message: string, fieldErrors: FieldError[] = []) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
  }

  /** The message for one form field, if the backend blamed it. */
  forField(name: string): string | undefined {
    return this.fieldErrors.find((e) => e.field === name)?.message
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`,
        ...options.headers,
      },
    })
  } catch {
    // fetch only rejects when the request never completed.
    throw new ApiError(0, 'Cannot reach the API. Is the backend running?')
  }

  if (response.status === 204) return undefined as T
  if (response.ok) return response.json() as Promise<T>

  // Errors are either {detail, errors:[...]} from validation, or {detail}.
  const body = await response.json().catch(() => null)
  const detail = typeof body?.detail === 'string' ? body.detail : 'Request failed'
  throw new ApiError(response.status, detail, body?.errors ?? [])
}

export const api = {
  get: <T,>(path: string) => request<T>(path),
  post: <T,>(path: string, body: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T,>(path: string, body: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (path: string) => request<void>(path, { method: 'DELETE' }),
}

/** Build a query string, leaving out empty values. */
export function query(params: Record<string, string | number | undefined>): string {
  const pairs = Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  if (pairs.length === 0) return ''
  return '?' + new URLSearchParams(pairs.map(([k, v]) => [k, String(v)])).toString()
}
