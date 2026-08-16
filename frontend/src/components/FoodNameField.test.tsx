import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { calledUrls, mockApi } from '../test/helpers'
import FoodNameField from './FoodNameField'

function suggestions(results: unknown[], extra: Record<string, unknown> = {}) {
  return {
    '/api/foods/search': { results, source: 'fdc', message: null, ...extra },
  }
}

function setup(props: Partial<Parameters<typeof FoodNameField>[0]> = {}) {
  const onChange = vi.fn()
  const onPickCalories = vi.fn()

  function Wrapper() {
    // Mirrors how EntryDialog drives this: the value lives in parent state.
    const [value, setValue] = useState('')
    return (
      <FoodNameField
        value={value}
        onChange={(next) => {
          setValue(next)
          onChange(next)
        }}
        onPickCalories={onPickCalories}
        {...props}
      />
    )
  }

  render(<Wrapper />)
  return { onChange, onPickCalories }
}

describe('FoodNameField', () => {
  it('does not search until two characters are typed', async () => {
    const fetchMock = mockApi(suggestions([]))
    setup()

    await userEvent.type(screen.getByLabelText(/Food name/), 'b')
    await new Promise((r) => setTimeout(r, 600))

    expect(calledUrls(fetchMock).filter((u) => u.includes('/api/foods/search'))).toHaveLength(0)
  })

  it('debounces, so typing a word costs one request', async () => {
    const fetchMock = mockApi(suggestions([]))
    setup()

    await userEvent.type(screen.getByLabelText(/Food name/), 'banana')
    await waitFor(
      () => {
        expect(
          calledUrls(fetchMock).filter((u) => u.includes('/api/foods/search')).length,
        ).toBeGreaterThan(0)
      },
      { timeout: 2000 },
    )

    const searches = calledUrls(fetchMock).filter((u) => u.includes('/api/foods/search'))
    expect(searches.length).toBeLessThanOrEqual(2)
  })

  it('shows suggestions with their calorie value', async () => {
    mockApi(
      suggestions([
        { name: 'Bananas, raw', calories: 89, brand: null, serving_description: null, data_type: 'SR Legacy' },
      ]),
    )
    setup()

    await userEvent.type(screen.getByLabelText(/Food name/), 'banana')

    expect(await screen.findByText('Bananas, raw', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(screen.getByText(/89 kcal \/ 100g/)).toBeInTheDocument()
  })

  it('fills the calorie field when a suggestion is picked', async () => {
    mockApi(
      suggestions([
        { name: 'Bananas, raw', calories: 89, brand: null, serving_description: null, data_type: 'SR Legacy' },
      ]),
    )
    const { onPickCalories } = setup()

    await userEvent.type(screen.getByLabelText(/Food name/), 'banana')
    await userEvent.click(await screen.findByText('Bananas, raw', {}, { timeout: 2000 }))

    expect(onPickCalories).toHaveBeenCalledWith(89)
  })

  it('does not overwrite calories for a suggestion that has none', async () => {
    mockApi(
      suggestions([
        { name: 'Mystery food', calories: null, brand: null, serving_description: null, data_type: 'Branded' },
      ]),
    )
    const { onPickCalories } = setup()

    await userEvent.type(screen.getByLabelText(/Food name/), 'mystery')
    await userEvent.click(await screen.findByText('Mystery food', {}, { timeout: 2000 }))

    expect(onPickCalories).not.toHaveBeenCalled()
  })

  it('tells the user to type manually when the lookup is unavailable', async () => {
    mockApi({
      '/api/foods/search': {
        results: [],
        source: 'unavailable',
        message: 'Food database request limit reached. Please enter the details manually.',
      },
    })
    setup()

    await userEvent.type(screen.getByLabelText(/Food name/), 'banana')

    expect(
      await screen.findByText(/enter the details manually/i, {}, { timeout: 2000 }),
    ).toBeInTheDocument()
  })

  it('stays usable when the search request fails outright', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    setup()

    const input = screen.getByLabelText(/Food name/)
    await userEvent.type(input, 'banana')

    expect(
      await screen.findByText(/manually/i, {}, { timeout: 2000 }),
    ).toBeInTheDocument()
    expect(input).toHaveValue('banana') // free text still accepted
  })
})
