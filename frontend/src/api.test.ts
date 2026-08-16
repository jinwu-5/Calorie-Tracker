import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api, query } from './api'

/** Await a request that should fail, and hand back the typed error. */
async function failing(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise
  } catch (error) {
    return error as ApiError
  }
  throw new Error('expected the request to fail, but it succeeded')
}

function stubFetch(response: () => Response | Promise<Response>) {
  const mock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => response())
  vi.stubGlobal('fetch', mock)
  return mock
}

describe('query', () => {
  it('drops empty and undefined values', () => {
    expect(query({ a: '1', b: '', c: undefined, d: 0 })).toBe('?a=1&d=0')
  })

  it('returns an empty string when nothing is set', () => {
    expect(query({ a: '', b: undefined })).toBe('')
  })
})

describe('api', () => {
  beforeEach(() => {
    localStorage.setItem('calorie-tracker-token', 'my-token')
  })

  it('sends the bearer token', async () => {
    const fetchMock = stubFetch(() => new Response('{}', { status: 200 }))

    await api.get('/api/me')

    const init = fetchMock.mock.calls[0][1]
    const headers = init?.headers as Record<string, string>
    expect(headers.Authorization).toBe('Bearer my-token')
  })

  it('returns undefined for 204 rather than trying to parse a body', async () => {
    stubFetch(() => new Response(null, { status: 204 }))
    await expect(api.delete('/api/entries/1')).resolves.toBeUndefined()
  })

  it('turns a 422 into field errors the form can use', async () => {
    stubFetch(
      () =>
        new Response(
          JSON.stringify({
            detail: 'Validation failed',
            errors: [{ field: 'calories', message: 'Input should be greater than 0' }],
          }),
          { status: 422 },
        ),
    )

    const error = await failing(api.post('/api/entries', {}))

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(422)
    expect(error.forField('calories')).toBe('Input should be greater than 0')
    expect(error.forField('name')).toBeUndefined()
  })

  it('reports an unreachable API instead of throwing a raw network error', async () => {
    stubFetch(() => {
      throw new TypeError('Failed to fetch')
    })

    const error = await failing(api.get('/api/me'))

    expect(error.status).toBe(0)
    expect(error.message).toMatch(/backend running/i)
  })

  it('passes through the detail of other errors', async () => {
    stubFetch(() => new Response(JSON.stringify({ detail: 'Entry not found' }), { status: 404 }))

    const error = await failing(api.get('/api/entries/999'))

    expect(error.status).toBe(404)
    expect(error.message).toBe('Entry not found')
  })
})
