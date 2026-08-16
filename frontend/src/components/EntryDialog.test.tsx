import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api'
import { alice, entry, mockApi } from '../test/helpers'
import EntryDialog from './EntryDialog'

function open(props: Partial<Parameters<typeof EntryDialog>[0]> = {}) {
  const onSubmit = props.onSubmit ?? vi.fn().mockResolvedValue(undefined)
  render(
    <EntryDialog
      open
      entry={null}
      onClose={vi.fn()}
      onSubmit={onSubmit}
      {...props}
    />,
  )
  return { onSubmit }
}

describe('EntryDialog validation', () => {
  it('refuses to submit an empty form', async () => {
    mockApi({ '/api/foods/search': { results: [], source: 'fdc', message: null } })
    const { onSubmit } = open()

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findAllByText('Required')).not.toHaveLength(0)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('rejects a blank name even when everything else is valid', async () => {
    mockApi({ '/api/foods/search': { results: [], source: 'fdc', message: null } })
    const { onSubmit } = open()

    await userEvent.type(screen.getByLabelText(/Calories/), '250')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Required')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('rejects a whitespace-only name, matching the API rule', async () => {
    mockApi({ '/api/foods/search': { results: [], source: 'fdc', message: null } })
    const { onSubmit } = open()

    await userEvent.type(screen.getByLabelText(/Food name/), '   ')
    await userEvent.type(screen.getByLabelText(/Calories/), '250')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Required')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('rejects zero and negative calories', async () => {
    mockApi({ '/api/foods/search': { results: [], source: 'fdc', message: null } })
    const { onSubmit } = open()

    await userEvent.type(screen.getByLabelText(/Food name/), 'Toast')
    await userEvent.type(screen.getByLabelText(/Calories/), '0')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Must be more than 0')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('rejects a calorie count above the API limit', async () => {
    mockApi({ '/api/foods/search': { results: [], source: 'fdc', message: null } })
    const { onSubmit } = open()

    await userEvent.type(screen.getByLabelText(/Food name/), 'Cake')
    await userEvent.type(screen.getByLabelText(/Calories/), '20001')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText(/At most 20000/)).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('rejects a date in the future', async () => {
    mockApi({ '/api/foods/search': { results: [], source: 'fdc', message: null } })
    const { onSubmit } = open()

    await userEvent.type(screen.getByLabelText(/Food name/), 'Soup')
    await userEvent.type(screen.getByLabelText(/Calories/), '300')
    await userEvent.clear(screen.getByLabelText(/Date and time/))
    await userEvent.type(screen.getByLabelText(/Date and time/), '2099-01-01T10:00')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Cannot be in the future')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('clears an error once the field is edited', async () => {
    mockApi({ '/api/foods/search': { results: [], source: 'fdc', message: null } })
    open()

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findAllByText('Required')).not.toHaveLength(0)

    await userEvent.type(screen.getByLabelText(/Food name/), 'Toast')

    await waitFor(() => {
      expect(screen.getByLabelText(/Food name/)).toHaveAttribute('aria-invalid', 'false')
    })
  })

  it('submits a valid entry', async () => {
    mockApi({ '/api/foods/search': { results: [], source: 'fdc', message: null } })
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    open({ onSubmit })

    await userEvent.type(screen.getByLabelText(/Food name/), '  Grilled cheese  ')
    await userEvent.type(screen.getByLabelText(/Calories/), '450')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    const submitted = onSubmit.mock.calls[0][0]
    expect(submitted.name).toBe('Grilled cheese') // trimmed
    expect(submitted.calories).toBe(450)
    expect(submitted.consumed_at).toMatch(/Z$/) // sent as UTC
  })

  it('shows API field errors when the server rejects a submission', async () => {
    mockApi({ '/api/foods/search': { results: [], source: 'fdc', message: null } })
    const onSubmit = vi
      .fn()
      .mockRejectedValue(
        new ApiError(422, 'Validation failed', [
          { field: 'name', message: 'Food name must not be blank' },
        ]),
      )
    open({ onSubmit })

    await userEvent.type(screen.getByLabelText(/Food name/), 'x')
    await userEvent.type(screen.getByLabelText(/Calories/), '100')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Food name must not be blank')).toBeInTheDocument()
  })

  it('prefills when editing', () => {
    mockApi({ '/api/foods/search': { results: [], source: 'fdc', message: null } })
    open({ entry: entry({ name: 'Pizza', calories: 800 }) })

    expect(screen.getByLabelText(/Food name/)).toHaveValue('Pizza')
    expect(screen.getByLabelText(/Calories/)).toHaveValue(800)
  })

  it('offers a user picker only when an admin is creating', () => {
    mockApi({ '/api/foods/search': { results: [], source: 'fdc', message: null } })
    open({ users: [alice] })

    expect(screen.getByLabelText(/User/)).toBeInTheDocument()
  })

  it('hides the user picker when editing, since the owner cannot change', () => {
    mockApi({ '/api/foods/search': { results: [], source: 'fdc', message: null } })
    open({ users: [alice], entry: entry() })

    expect(screen.queryByLabelText(/User/)).not.toBeInTheDocument()
  })
})
