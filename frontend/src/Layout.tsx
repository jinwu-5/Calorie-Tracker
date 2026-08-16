import {
  AppBar,
  Box,
  Button,
  Chip,
  Container,
  MenuItem,
  TextField,
  Toolbar,
  Typography,
} from '@mui/material'
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom'
import { useCurrentUser } from './currentUserContext'
import { demoAccounts } from './auth'

const NAV = [
  { to: '/', label: 'My entries', adminOnly: false },
  { to: '/admin/entries', label: 'All entries', adminOnly: true },
  { to: '/admin/report', label: 'Report', adminOnly: true },
]

export default function Layout() {
  const { user, token, switchAccount, signOut } = useCurrentUser()
  const { pathname } = useLocation()
  const accounts = demoAccounts()

  // A pasted token will not match the dropdown, so fall back to blank.
  const selected = accounts.some((a) => a.token === token) ? token : ''

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'grey.50' }}>
      <AppBar position="static">
        <Toolbar sx={{ gap: 2, flexWrap: 'wrap' }}>
          <Typography variant="h6" component="div" sx={{ mr: 2 }}>
            Calorie Tracker
          </Typography>

          {NAV.filter((item) => !item.adminOnly || user?.role === 'admin').map((item) => (
            <Button
              key={item.to}
              component={RouterLink}
              to={item.to}
              color="inherit"
              variant={pathname === item.to ? 'outlined' : 'text'}
            >
              {item.label}
            </Button>
          ))}

          <Box sx={{ flexGrow: 1 }} />

          {user && (
            <Chip
              label={user.role === 'admin' ? `${user.name} (admin)` : user.name}
              color={user.role === 'admin' ? 'secondary' : 'default'}
              size="small"
            />
          )}

          {/* Swaps the bearer token, so this signs in as a different person
              rather than granting the current one more access. No floating
              label: it would be clipped by the toolbar. */}
          <Typography variant="caption" sx={{ opacity: 0.8 }}>
            Signed in as
          </Typography>
          <TextField
            select
            size="small"
            value={selected}
            onChange={(event) => switchAccount(event.target.value)}
            sx={{ minWidth: 210, bgcolor: 'background.paper', borderRadius: 1 }}
            slotProps={{ htmlInput: { 'aria-label': 'Account' } }}
          >
            {selected === '' && (
              <MenuItem value="" disabled>
                Custom token
              </MenuItem>
            )}
            {accounts.map((account) => (
              <MenuItem key={account.token} value={account.token}>
                {account.label}
              </MenuItem>
            ))}
          </TextField>

          <Button color="inherit" onClick={signOut}>
            Sign out
          </Button>
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Outlet />
      </Container>
    </Box>
  )
}
