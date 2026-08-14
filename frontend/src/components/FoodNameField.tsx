import { Autocomplete, Box, CircularProgress, TextField, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { api, query } from '../api'
import type { FoodSearch, FoodSuggestion } from '../types'

type Props = {
  value: string
  onChange: (name: string) => void
  /** Called when a suggestion carries a calorie value, to fill the other field. */
  onPickCalories: (calories: number) => void
  error?: string
  disabled?: boolean
}

const DEBOUNCE_MS = 350
const MIN_QUERY = 2

/**
 * Food name input with suggestions from USDA FoodData Central.
 *
 * Free text is always allowed. If the lookup fails the field keeps working and
 * says so, because the assignment requires manual entry to stay possible.
 */
export default function FoodNameField({
  value,
  onChange,
  onPickCalories,
  error,
  disabled,
}: Props) {
  const [options, setOptions] = useState<FoodSuggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    const term = value.trim()
    if (term.length < MIN_QUERY) {
      setOptions([])
      setNotice(null)
      return
    }

    // Wait for a pause in typing: one request per word, not per keystroke.
    let cancelled = false
    const timer = setTimeout(() => {
      setLoading(true)
      api
        .get<FoodSearch>(`/api/foods/search${query({ q: term, limit: 8 })}`)
        .then((result) => {
          if (cancelled) return
          setOptions(result.results)
          setNotice(result.source === 'unavailable' ? result.message : null)
        })
        .catch(() => {
          if (cancelled) return
          setOptions([])
          setNotice('Could not reach the food database. Enter the details manually.')
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }, DEBOUNCE_MS)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [value])

  return (
    <Autocomplete
      freeSolo
      disabled={disabled}
      options={options}
      filterOptions={(options) => options} // already ranked by the backend
      inputValue={value}
      onInputChange={(_event, next) => onChange(next)}
      getOptionLabel={(option) => (typeof option === 'string' ? option : option.name)}
      isOptionEqualToValue={() => false}
      onChange={(_event, picked) => {
        if (picked && typeof picked !== 'string') {
          onChange(picked.name)
          if (picked.calories != null) onPickCalories(picked.calories)
        }
      }}
      renderOption={(props, option) => {
        const { key, ...rest } = props as { key: string } & Record<string, unknown>
        return (
          <Box component="li" key={key} {...rest}>
            <Box>
              <Typography variant="body2">{option.name}</Typography>
              <Typography variant="caption" color="text.secondary">
                {option.calories != null ? `${option.calories} kcal / 100g` : 'No calorie data'}
                {option.brand ? ` · ${option.brand}` : ''}
              </Typography>
            </Box>
          </Box>
        )
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Food name"
          required
          autoFocus
          error={Boolean(error)}
          helperText={error ?? notice ?? ' '}
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps.input,
              endAdornment: (
                <>
                  {loading ? <CircularProgress size={18} /> : null}
                  {params.slotProps.input.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  )
}
