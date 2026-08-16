import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import type { AdminEntry, EntryList, FoodEntry, Report, User } from '../types'

export const alice: User = {
  id: 1,
  name: 'Alice',
  email: 'alice@test.local',
  role: 'user',
  daily_calorie_limit: 2100,
}

export const admin: User = { ...alice, id: 3, name: 'Rita', role: 'admin' }

export function entry(overrides: Partial<FoodEntry> = {}): FoodEntry {
  return {
    id: 1,
    user_id: 1,
    name: 'Banana',
    calories: 105,
    consumed_at: '2026-06-15T12:00:00Z',
    ...overrides,
  }
}

export function entryList(overrides: Partial<EntryList> = {}): EntryList {
  return {
    entries: [entry()],
    daily_summaries: [
      {
        day: '2026-06-15',
        total_calories: 105,
        entry_count: 1,
        limit: 2100,
        over_limit: false,
      },
    ],
    daily_calorie_limit: 2100,
    ...overrides,
  }
}

export function adminEntry(overrides: Partial<AdminEntry> = {}): AdminEntry {
  return { ...entry(), user: alice, ...overrides }
}

export function report(overrides: Partial<Report> = {}): Report {
  return {
    window_days: 7,
    period_start: '2026-06-09',
    period_end: '2026-06-15',
    entry_counts: {
      last_7_days: 20,
      previous_7_days: 16,
      difference: 4,
      percent_change: 25,
    },
    average_calories_per_user: 9800,
    average_calories_per_user_per_day: 1400,
    per_user: [
      {
        user_id: 1,
        user_name: 'Alice',
        total_calories: 9800,
        entry_count: 20,
        average_calories_per_day: 1400,
      },
    ],
    ...overrides,
  }
}

/**
 * Stub `fetch` with a map of URL fragment -> response.
 *
 * Routes are matched by substring, so '/api/entries' catches the query string
 * too. Returns the mock so tests can assert on the calls that were made.
 */
export function mockApi(routes: Record<string, unknown>, status = 200) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    const match = Object.keys(routes).find((key) => url.includes(key))
    if (match === undefined) {
      throw new Error(`No mock for ${url}`)
    }
    const body = routes[match]
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** The URLs a mocked fetch was called with. */
export function calledUrls(fetchMock: ReturnType<typeof vi.fn>): string[] {
  return fetchMock.mock.calls.map((call) => String(call[0]))
}

export function renderWithRouter(ui: ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}
