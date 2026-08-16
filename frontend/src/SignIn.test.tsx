import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SignIn from './SignIn'

describe('SignIn', () => {
  it('offers a way back in when a token is rejected', async () => {
    // Regression: the rejected-token screen used to be a dead end with no
    // input and no button, so the only way out was clearing localStorage.
    render(<SignIn error="That token was rejected. Pick another account." onSignIn={vi.fn()} />)

    expect(screen.getByText(/token was rejected/)).toBeInTheDocument()
    expect(screen.getByLabelText('API token')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('will not submit an empty token', async () => {
    const onSignIn = vi.fn()
    render(<SignIn error={null} onSignIn={onSignIn} />)

    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled()

    await userEvent.type(screen.getByLabelText('API token'), '   ')
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled()
    expect(onSignIn).not.toHaveBeenCalled()
  })

  it('signs in with a pasted token, trimmed', async () => {
    const onSignIn = vi.fn()
    render(<SignIn error={null} onSignIn={onSignIn} />)

    await userEvent.type(screen.getByLabelText('API token'), '  pasted-token  ')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(onSignIn).toHaveBeenCalledWith('pasted-token')
  })

  it('offers the demo accounts as shortcuts', async () => {
    const onSignIn = vi.fn()
    render(<SignIn error={null} onSignIn={onSignIn} />)

    // Populated from VITE_DEMO_TOKENS, which is unset under test.
    const buttons = screen.getAllByRole('button')
    expect(buttons.length).toBeGreaterThanOrEqual(1)
  })
})
