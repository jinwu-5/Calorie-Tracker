import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { CurrentUserContext } from '../currentUserContext'
import type { CurrentUserValue } from '../currentUserContext'
import { alice, calledUrls, entry, entryList, mockApi, renderWithRouter } from '../test/helpers'
import EntriesPage from './EntriesPage'

function context(user = alice, token = 'test-token'): CurrentUserValue {
  return {
    user,
    loading: false,
    error: null,
    token,
    switchAccount: vi.fn(),
    signOut: vi.fn(),
    reload: vi.fn(),
  }
}

function renderPage(user = alice) {
  return renderWithRouter(
    <CurrentUserContext.Provider value={context(user)}>
      <EntriesPage />
    </CurrentUserContext.Provider>,
  )
}

const overLimitDay = {
  day: '2026-06-15',
  total_calories: 2417,
  entry_count: 2,
  limit: 2100,
  over_limit: true,
}

describe('EntriesPage', () => {
  it('shows the caller’s daily limit', async () => {
    mockApi({ '/api/entries': entryList() })
    renderPage()

    expect(await screen.findByText(/Daily limit 2100 kcal/)).toBeInTheDocument()
  })

  it('lists entries grouped under their day', async () => {
    mockApi({
      '/api/entries': entryList({
        entries: [entry({ name: 'Porridge' }), entry({ id: 2, name: 'Apple' })],
        daily_summaries: [{ ...overLimitDay, over_limit: false, total_calories: 200 }],
      }),
    })
    renderPage()

    expect(await screen.findByText('Porridge')).toBeInTheDocument()
    expect(screen.getByText('Apple')).toBeInTheDocument()
  })

  it('flags a day that is over the limit', async () => {
    mockApi({
      '/api/entries': entryList({ daily_summaries: [overLimitDay] }),
    })
    renderPage()

    expect(await screen.findByText(/2417 \/ 2100 kcal/)).toBeInTheDocument()
    expect(screen.getByText(/over limit/)).toBeInTheDocument()
  })

  it('does not flag a day exactly on the limit', async () => {
    mockApi({
      '/api/entries': entryList({
        daily_summaries: [
          { ...overLimitDay, total_calories: 2100, over_limit: false },
        ],
      }),
    })
    renderPage()

    expect(await screen.findByText(/2100 \/ 2100 kcal/)).toBeInTheDocument()
    expect(screen.queryByText(/over limit/)).not.toBeInTheDocument()
  })

  it('summarises how many days are over the limit', async () => {
    mockApi({
      '/api/entries': entryList({
        daily_summaries: [
          overLimitDay,
          { ...overLimitDay, day: '2026-06-14' },
          { ...overLimitDay, day: '2026-06-13', over_limit: false },
        ],
      }),
    })
    renderPage()

    expect(await screen.findByText('2 days are over your calorie limit.')).toBeInTheDocument()
  })

  it('uses the singular for one day', async () => {
    mockApi({ '/api/entries': entryList({ daily_summaries: [overLimitDay] }) })
    renderPage()

    expect(await screen.findByText('1 day is over your calorie limit.')).toBeInTheDocument()
  })

  it('sends the date range to the API', async () => {
    const fetchMock = mockApi({ '/api/entries': entryList() })
    renderPage()
    await screen.findByText(/Daily limit/)

    await userEvent.type(screen.getByLabelText('From'), '2026-06-01')
    await userEvent.type(screen.getByLabelText('To'), '2026-06-07')

    await waitFor(() => {
      expect(
        calledUrls(fetchMock).some(
          (u) => u.includes('date_from=2026-06-01') && u.includes('date_to=2026-06-07'),
        ),
      ).toBe(true)
    })
  })

  it('does not request an inverted range', async () => {
    const fetchMock = mockApi({ '/api/entries': entryList() })
    renderPage()
    await screen.findByText(/Daily limit/)

    // Setting only "From" is a valid filter and does fetch. The invariant is
    // that the invalid combination never reaches the API.
    await userEvent.type(screen.getByLabelText('From'), '2026-06-20')
    await userEvent.type(screen.getByLabelText('To'), '2026-06-01')

    expect(await screen.findByText('Must be on or after the start date')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 300))
    expect(
      calledUrls(fetchMock).some(
        (u) => u.includes('date_from=2026-06-20') && u.includes('date_to=2026-06-01'),
      ),
    ).toBe(false)
  })

  it('explains an empty result differently when filtering', async () => {
    mockApi({ '/api/entries': entryList({ entries: [], daily_summaries: [] }) })
    renderPage()

    expect(await screen.findByText(/No entries yet/)).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('From'), '2026-06-01')
    expect(await screen.findByText(/No entries in this date range/)).toBeInTheDocument()
  })

  it('refetches when the account is switched', async () => {
    // Regression: the list used to keep showing the previous user's entries,
    // because the fetch did not depend on the active token.
    const fetchMock = mockApi({ '/api/entries': entryList() })
    const { rerender } = renderWithRouter(
      <CurrentUserContext.Provider value={context(alice, 'alice-token')}>
        <EntriesPage />
      </CurrentUserContext.Provider>,
    )
    await screen.findByText(/Daily limit/)
    const before = calledUrls(fetchMock).length

    rerender(
      <MemoryRouter>
        <CurrentUserContext.Provider value={context(alice, 'bob-token')}>
          <EntriesPage />
        </CurrentUserContext.Provider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(calledUrls(fetchMock).length).toBeGreaterThan(before)
    })
  })

  it('surfaces an API failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ detail: 'Boom' }), { status: 500 })),
    )
    renderPage()

    expect(await screen.findByText('Boom')).toBeInTheDocument()
  })
})
