import AddIcon from '@mui/icons-material/Add'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, query } from '../api'
import { useCurrentUser } from '../currentUserContext'
import ConfirmDialog from '../components/ConfirmDialog'
import DateRangeFilter from '../components/DateRangeFilter'
import type { DateRange } from '../components/DateRangeFilter'
import DayGroup from '../components/DayGroup'
import EntryDialog from '../components/EntryDialog'
import type { EntryFormValues } from '../components/EntryDialog'
import { localDayOf } from '../dates'
import type { EntryList, FoodEntry } from '../types'

export default function EntriesPage() {
  const { user, token } = useCurrentUser()
  const [data, setData] = useState<EntryList | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [range, setRange] = useState<DateRange>({ from: '', to: '' })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<FoodEntry | null>(null)
  const [deleting, setDeleting] = useState<FoodEntry | null>(null)
  const [busy, setBusy] = useState(false)

  const invalidRange = Boolean(range.from && range.to && range.from > range.to)

  const load = useCallback(() => {
    if (invalidRange) return
    setLoading(true)
    api
      .get<EntryList>(`/api/entries${query({ date_from: range.from, date_to: range.to })}`)
      .then((result) => {
        setData(result)
        setError(null)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
    // `token` is not read here because the api client picks it up itself, but
    // the response depends on it: switching accounts must refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from, range.to, invalidRange, token])

  useEffect(load, [load])

  // The API returns a flat list plus per-day totals; pair them up for display.
  const groups = useMemo(() => {
    if (!data) return []
    return data.daily_summaries.map((summary) => ({
      summary,
      entries: data.entries.filter((entry) => localDayOf(entry.consumed_at) === summary.day),
    }))
  }, [data])

  const daysOverLimit = data?.daily_summaries.filter((s) => s.over_limit).length ?? 0

  const save = async (values: EntryFormValues) => {
    if (editing) await api.patch(`/api/entries/${editing.id}`, values)
    else await api.post('/api/entries', values)
    load()
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await api.delete(`/api/entries/${deleting.id}`)
      setDeleting(null)
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete the entry')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Stack direction="row" sx={{ mb: 3, alignItems: 'center' }}>
        <Box>
          <Typography variant="h5">My entries</Typography>
          <Typography variant="body2" color="text.secondary">
            Daily limit {user?.daily_calorie_limit} kcal
          </Typography>
        </Box>
        <Box sx={{ flexGrow: 1 }} />
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => {
            setEditing(null)
            setDialogOpen(true)
          }}
        >
          Add entry
        </Button>
      </Stack>

      <DateRangeFilter value={range} onChange={setRange} />

      {daysOverLimit > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {daysOverLimit === 1
            ? '1 day is over your calorie limit.'
            : `${daysOverLimit} days are over your calorie limit.`}
        </Alert>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {loading && !data ? (
        <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : groups.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="text.secondary">
            {range.from || range.to
              ? 'No entries in this date range.'
              : 'No entries yet. Add your first one.'}
          </Typography>
        </Paper>
      ) : (
        groups.map((group) => (
          <DayGroup
            key={group.summary.day}
            summary={group.summary}
            entries={group.entries}
            onEdit={(entry) => {
              setEditing(entry)
              setDialogOpen(true)
            }}
            onDelete={setDeleting}
          />
        ))
      )}

      <EntryDialog
        open={dialogOpen}
        entry={editing}
        onClose={() => setDialogOpen(false)}
        onSubmit={save}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="Delete entry?"
        message={`"${deleting?.name}" will be permanently removed.`}
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </>
  )
}
