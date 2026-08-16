import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { demoAccounts } from './auth'

type Props = {
  error: string | null
  onSignIn: (token: string) => void
}

/**
 * Token entry. There is no password: the assignment allows predefined tokens,
 * so the token itself is the credential. This screen exists so a rejected or
 * missing token has a way out that does not involve clearing localStorage.
 */
export default function SignIn({ error, onSignIn }: Props) {
  const [token, setToken] = useState('')
  const accounts = demoAccounts()

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (token.trim()) onSignIn(token.trim())
  }

  return (
    <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100vh', p: 2 }}>
      <Card variant="outlined" sx={{ maxWidth: 460, width: '100%' }}>
        <CardContent>
          <Typography variant="h5" gutterBottom>
            Calorie Tracker
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Sign in with an API token.
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          <form onSubmit={submit}>
            <Stack direction="row" spacing={1}>
              <TextField
                fullWidth
                size="small"
                label="API token"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                autoFocus
              />
              <Button
                type="submit"
                variant="contained"
                disabled={!token.trim()}
                sx={{ whiteSpace: 'nowrap' }}
              >
                Sign in
              </Button>
            </Stack>
          </form>

          {accounts.length > 0 && (
            <>
              <Divider sx={{ my: 2 }}>or use a demo account</Divider>
              <Stack spacing={1}>
                {accounts.map((account) => (
                  <Button
                    key={account.token}
                    variant="outlined"
                    onClick={() => onSignIn(account.token)}
                  >
                    {account.label}
                  </Button>
                ))}
              </Stack>
            </>
          )}

          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
            Tokens are seeded by <code>make seed</code> and listed by{' '}
            <code>make tokens</code>.
          </Typography>
        </CardContent>
      </Card>
    </Box>
  )
}
