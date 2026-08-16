import { Alert, Box, CircularProgress, CssBaseline } from '@mui/material'
import SignIn from './SignIn'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import type { ReactElement } from 'react'
import { CurrentUserProvider } from './CurrentUser'
import { useCurrentUser } from './currentUserContext'
import Layout from './Layout'
import EntriesPage from './pages/EntriesPage'
import AdminEntriesPage from './pages/AdminEntriesPage'
import ReportPage from './pages/ReportPage'

/**
 * Blocks admin routes for regular users. The backend enforces this too: hiding
 * the nav is only cosmetic, the 403 is what actually protects the data.
 */
function RequireAdmin({ children }: { children: ReactElement }) {
  const { user, loading } = useCurrentUser()

  if (loading) return null
  if (user?.role !== 'admin') {
    return (
      <Alert severity="error">
        You need an administrator account to view this page.
      </Alert>
    )
  }
  return children
}

function Shell() {
  const { loading, error, user, switchAccount } = useCurrentUser()

  if (loading && !user) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <CircularProgress />
      </Box>
    )
  }

  // No usable token, so there is nothing to show but the sign-in screen.
  if (!user) {
    return <SignIn error={error} onSignIn={switchAccount} />
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<EntriesPage />} />
        <Route
          path="admin/entries"
          element={
            <RequireAdmin>
              <AdminEntriesPage />
            </RequireAdmin>
          }
        />
        <Route
          path="admin/report"
          element={
            <RequireAdmin>
              <ReportPage />
            </RequireAdmin>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <CssBaseline />
      <CurrentUserProvider>
        <Shell />
      </CurrentUserProvider>
    </BrowserRouter>
  )
}
