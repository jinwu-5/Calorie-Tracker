import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
} from '@mui/material'
import { useEffect, useState } from 'react'
import { ApiError } from '../api'
import { nowForInput, toLocalInput, toUtcIso } from '../dates'
import type { FoodEntry, User } from '../types'
import FoodNameField from './FoodNameField'

// Mirrors the limits the API enforces, so a valid form cannot produce a 422.
const MAX_NAME = 100
const MAX_CALORIES = 20_000

export type EntryFormValues = {
  name: string
  calories: number
  consumed_at: string
  user_id?: number
}

type Props = {
  open: boolean
  entry: FoodEntry | null
  onClose: () => void
  onSubmit: (values: EntryFormValues) => Promise<void>
  /** Admin only: lets the entry be filed against another user. */
  users?: User[]
}

type Errors = Partial<Record<'name' | 'calories' | 'consumed_at' | 'user_id', string>>

function validate(name: string, calories: string, consumedAt: string): Errors {
  const errors: Errors = {}

  if (!name.trim()) errors.name = 'Required'
  else if (name.trim().length > MAX_NAME) errors.name = `At most ${MAX_NAME} characters`

  if (calories.trim() === '') {
    errors.calories = 'Required'
  } else {
    const value = Number(calories)
    if (!Number.isInteger(value)) errors.calories = 'Whole numbers only'
    else if (value <= 0) errors.calories = 'Must be more than 0'
    else if (value > MAX_CALORIES) errors.calories = `At most ${MAX_CALORIES}`
  }

  if (!consumedAt) {
    errors.consumed_at = 'Required'
  } else if (new Date(consumedAt).getTime() > Date.now() + 60_000) {
    errors.consumed_at = 'Cannot be in the future'
  }

  return errors
}

export default function EntryDialog({ open, entry, onClose, onSubmit, users }: Props) {
  const [name, setName] = useState('')
  const [calories, setCalories] = useState('')
  const [consumedAt, setConsumedAt] = useState(nowForInput)
  const [userId, setUserId] = useState<number | ''>('')
  const [errors, setErrors] = useState<Errors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Reset whenever the dialog opens, so a cancelled edit leaves nothing behind.
  useEffect(() => {
    if (!open) return
    setName(entry?.name ?? '')
    setCalories(entry ? String(entry.calories) : '')
    setConsumedAt(entry ? toLocalInput(entry.consumed_at) : nowForInput())
    setUserId(entry?.user_id ?? (users?.[0]?.id ?? ''))
    setErrors({})
    setSubmitError(null)
  }, [open, entry, users])

  // Clear a field's error as soon as it is edited, rather than leaving it red
  // until the next save attempt.
  const clearError = (field: keyof Errors) =>
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev))

  const handleSubmit = async () => {
    const found = validate(name, calories, consumedAt)
    if (users && !entry && !userId) found.user_id = 'Required'

    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    setSubmitError(null)
    try {
      await onSubmit({
        name: name.trim(),
        calories: Number(calories),
        consumed_at: toUtcIso(consumedAt),
        ...(users && !entry ? { user_id: Number(userId) } : {}),
      })
      onClose()
    } catch (err) {
      // The API validates independently; surface anything the form missed.
      if (err instanceof ApiError && err.fieldErrors.length > 0) {
        setErrors(
          Object.fromEntries(err.fieldErrors.map((e) => [e.field, e.message])) as Errors,
        )
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Could not save the entry')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{entry ? 'Edit entry' : 'Add entry'}</DialogTitle>
      <DialogContent>
        <Stack spacing={1} sx={{ mt: 1 }}>
          {submitError && <Alert severity="error">{submitError}</Alert>}

          {users && !entry && (
            <TextField
              select
              label="User"
              required
              value={userId}
              onChange={(event) => {
                setUserId(Number(event.target.value))
                clearError('user_id')
              }}
              error={Boolean(errors.user_id)}
              helperText={errors.user_id ?? ' '}
            >
              {users.map((user) => (
                <MenuItem key={user.id} value={user.id}>
                  {user.name}
                </MenuItem>
              ))}
            </TextField>
          )}

          <FoodNameField
            value={name}
            onChange={(next) => {
              setName(next)
              clearError('name')
            }}
            onPickCalories={(value) => {
              setCalories(String(value))
              clearError('calories')
            }}
            error={errors.name}
            disabled={saving}
          />

          <TextField
            label="Calories"
            required
            type="number"
            value={calories}
            onChange={(event) => {
              setCalories(event.target.value)
              clearError('calories')
            }}
            error={Boolean(errors.calories)}
            helperText={errors.calories ?? 'kcal'}
            disabled={saving}
            slotProps={{ htmlInput: { min: 1, max: MAX_CALORIES, step: 1 } }}
          />

          <TextField
            label="Date and time"
            required
            type="datetime-local"
            value={consumedAt}
            onChange={(event) => {
              setConsumedAt(event.target.value)
              clearError('consumed_at')
            }}
            error={Boolean(errors.consumed_at)}
            helperText={errors.consumed_at ?? ' '}
            disabled={saving}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button onClick={handleSubmit} variant="contained" disabled={saving}>
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
