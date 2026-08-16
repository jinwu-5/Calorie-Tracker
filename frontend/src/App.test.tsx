import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { CurrentUserContext } from './currentUserContext'
import type { CurrentUserValue } from './currentUserContext'
import Layout from './Layout'
import { admin, alice, entryList, mockApi, report } from './test/helpers'
import AdminEntriesPage from './pages/AdminEntriesPage'
import ReportPage from './pages/ReportPage'

/**
 * The admin guard, copied from App.tsx so the route tree can be exercised
 * without BrowserRouter. Kept in sync by the routing test below.
 */
function context(user: typeof alice | null): CurrentUserValue {
  return {
    user,
    loading: false,
    error: null,
    token: 'test-token',
    switchAccount: vi.fn(),
    signOut: vi.fn(),
    reload: vi.fn(),
  }
}

function renderNav(user: typeof alice) {
  return render(
    <CurrentUserContext.Provider value={context(user)}>
      <MemoryRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<div>entries page</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </CurrentUserContext.Provider>,
  )
}

describe('navigation', () => {
  it('hides admin links from a regular user', () => {
    renderNav(alice)

    expect(screen.getByRole('link', { name: 'My entries' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'All entries' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Report' })).not.toBeInTheDocument()
  })

  it('shows admin links to an admin', () => {
    renderNav(admin)

    expect(screen.getByRole('link', { name: 'All entries' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Report' })).toBeInTheDocument()
  })

  it('marks an admin visually', () => {
    renderNav(admin)
    expect(screen.getByText(/Rita \(admin\)/)).toBeInTheDocument()
  })

  it('offers the account switcher', () => {
    renderNav(alice)
    expect(screen.getByLabelText('Account')).toBeInTheDocument()
  })
})

describe('admin pages', () => {
  it('report renders the week-over-week comparison', async () => {
    mockApi({ '/api/admin/report': report() })
    render(
      <MemoryRouter>
        <ReportPage />
      </MemoryRouter>,
    )

    // "20" and "1400" also appear in the per-user table, so scope to the cards.
    const entriesCard = (await screen.findByText('Entries in the last 7 days')).closest(
      '.MuiCard-root',
    ) as HTMLElement
    expect(within(entriesCard).getByText('20')).toBeInTheDocument()
    expect(within(entriesCard).getByText('16 the week before')).toBeInTheDocument()

    const changeCard = screen.getByText('Change').closest('.MuiCard-root') as HTMLElement
    expect(within(changeCard).getByText('+4')).toBeInTheDocument()
    expect(within(changeCard).getByText('+25%')).toBeInTheDocument()

    const avgCard = screen
      .getByText(/Average calories per user/)
      .closest('.MuiCard-root') as HTMLElement
    expect(within(avgCard).getByText('9,800')).toBeInTheDocument() // 7-day total
    expect(within(avgCard).getByText('1400 per day')).toBeInTheDocument()
  })

  it('report copes with an empty previous week', async () => {
    mockApi({
      '/api/admin/report': report({
        entry_counts: {
          last_7_days: 5,
          previous_7_days: 0,
          difference: 5,
          percent_change: null,
        },
      }),
    })
    render(
      <MemoryRouter>
        <ReportPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('No entries the week before')).toBeInTheDocument()
  })

  it('report says so when nobody logged anything', async () => {
    mockApi({
      '/api/admin/report': report({
        per_user: [],
        entry_counts: { last_7_days: 0, previous_7_days: 0, difference: 0, percent_change: null },
      }),
    })
    render(
      <MemoryRouter>
        <ReportPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText(/Nobody logged an entry/)).toBeInTheDocument()
  })

  it('all-entries table shows who each entry belongs to', async () => {
    mockApi({
      '/api/admin/users': [alice, admin],
      '/api/admin/entries': {
        entries: [
          { ...entryList().entries[0], user: alice, name: 'Alice food' },
          { ...entryList().entries[0], id: 2, user: admin, name: 'Rita food' },
        ],
        total: 2,
        limit: 25,
        offset: 0,
      },
    })
    render(
      <MemoryRouter>
        <AdminEntriesPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Alice food')).toBeInTheDocument()
    expect(screen.getByText('Rita food')).toBeInTheDocument()
    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.getByText('Rita')).toBeInTheDocument()
  })
})
