import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/DeleteOutlineOutlined'
import EditIcon from '@mui/icons-material/EditOutlined'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { useCallback, useEffect, useState } from 'react'
import { api, query } from '../api'
import ConfirmDialog from '../components/ConfirmDialog'
import DateRangeFilter from '../components/DateRangeFilter'
import type { DateRange } from '../components/DateRangeFilter'
import EntryDialog from '../components/EntryDialog'
import type { EntryFormValues } from '../components/EntryDialog'
import { formatTime, localDayOf } from '../dates'
import type { AdminEntry, AdminEntryList, User } from '../types'

export default function AdminEntriesPage() {
  const [data, setData] = useState<AdminEntryList | null>(null)
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [range, setRange] = useState<DateRange>({ from: '', to: '' })
  const [userId, setUserId] = useState<number | ''>('')
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(25)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<AdminEntry | null>(null)
  const [deleting, setDeleting] = useState<AdminEntry | null>(null)
  const [busy, setBusy] = useState(false)

  const invalidRange = Boolean(range.from && range.to && range.from > range.to)

  useEffect(() => {
    api.get<User[]>('/api/admin/users').then(setUsers).catch(() => setUsers([]))
  }, [])

  const load = useCallback(() => {
    if (invalidRange) return
    setLoading(true)
    api
      .get<AdminEntryList>(
        `/api/admin/entries${query({
          user_id: userId === '' ? undefined : userId,
          date_from: range.from,
          date_to: range.to,
          limit: rowsPerPage,
          offset: page * rowsPerPage,
        })}`,
      )
      .then((result) => {
        setData(result)
        setError(null)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [userId, range.from, range.to, page, rowsPerPage, invalidRange])

  useEffect(load, [load])

  // Any filter change invalidates the current page number.
  const resetToFirstPage = () => setPage(0)

  const save = async (values: EntryFormValues) => {
    if (editing) {
      await api.patch(`/api/admin/entries/${editing.id}`, values)
      load()
    } else {
      await api.post('/api/admin/entries', values)
      // Go back to the first page, otherwise a new entry can land on a page
      // the admin is not looking at.
      if (page === 0) load()
      else setPage(0)
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await api.delete(`/api/admin/entries/${deleting.id}`)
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
          <Typography variant="h5">All entries</Typography>
          <Typography variant="body2" color="text.secondary">
            Every user's food entries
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

      <DateRangeFilter
        value={range}
        onChange={(next) => {
          setRange(next)
          resetToFirstPage()
        }}
      >
        <TextField
          select
          size="small"
          label="User"
          value={userId}
          onChange={(event) => {
            setUserId(event.target.value === '' ? '' : Number(event.target.value))
            resetToFirstPage()
          }}
          sx={{ minWidth: 180 }}
          slotProps={{ inputLabel: { shrink: true } }}
        >
          <MenuItem value="">Everyone</MenuItem>
          {users.map((user) => (
            <MenuItem key={user.id} value={user.id}>
              {user.name}
            </MenuItem>
          ))}
        </TextField>
      </DateRangeFilter>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {loading && !data ? (
        <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : (
        <Paper variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>User</TableCell>
                <TableCell>Food</TableCell>
                <TableCell>Date</TableCell>
                <TableCell>Time</TableCell>
                <TableCell align="right">Calories</TableCell>
                <TableCell align="right" sx={{ width: 96 }} />
              </TableRow>
            </TableHead>
            <TableBody>
              {data?.entries.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                    <Typography color="text.secondary">
                      No entries match these filters.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {data?.entries.map((entry) => (
                <TableRow key={entry.id} hover>
                  <TableCell>{entry.user.name}</TableCell>
                  <TableCell>{entry.name}</TableCell>
                  <TableCell>{localDayOf(entry.consumed_at)}</TableCell>
                  <TableCell>{formatTime(entry.consumed_at)}</TableCell>
                  <TableCell align="right">{entry.calories}</TableCell>
                  <TableCell align="right">
                    <IconButton
                      size="small"
                      aria-label={`Edit ${entry.name}`}
                      onClick={() => {
                        setEditing(entry)
                        setDialogOpen(true)
                      }}
                    >
                      <EditIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      size="small"
                      aria-label={`Delete ${entry.name}`}
                      onClick={() => setDeleting(entry)}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <TablePagination
            component="div"
            count={data?.total ?? 0}
            page={page}
            onPageChange={(_event, next) => setPage(next)}
            rowsPerPage={rowsPerPage}
            rowsPerPageOptions={[10, 25, 50]}
            onRowsPerPageChange={(event) => {
              setRowsPerPage(Number(event.target.value))
              resetToFirstPage()
            }}
          />
        </Paper>
      )}

      <EntryDialog
        open={dialogOpen}
        entry={editing}
        users={users}
        onClose={() => setDialogOpen(false)}
        onSubmit={save}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="Delete entry?"
        message={`"${deleting?.name}" belonging to ${deleting?.user.name} will be permanently removed.`}
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </>
  )
}
