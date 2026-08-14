import DeleteIcon from '@mui/icons-material/DeleteOutlineOutlined'
import EditIcon from '@mui/icons-material/EditOutlined'
import WarningIcon from '@mui/icons-material/WarningAmberRounded'
import {
  Box,
  Chip,
  Divider,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import { formatDayHeading, formatTime } from '../dates'
import type { DailySummary, FoodEntry } from '../types'

type Props = {
  summary: DailySummary
  entries: FoodEntry[]
  onEdit: (entry: FoodEntry) => void
  onDelete: (entry: FoodEntry) => void
}

export default function DayGroup({ summary, entries, onEdit, onDelete }: Props) {
  const over = summary.over_limit

  return (
    <Paper
      variant="outlined"
      sx={{ mb: 2, borderColor: over ? 'warning.main' : 'divider' }}
    >
      <Box
        sx={{
          px: 2,
          py: 1.5,
          bgcolor: over ? 'warning.50' : 'grey.50',
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          flexWrap: 'wrap',
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          {formatDayHeading(summary.day)}
        </Typography>

        <Box sx={{ flexGrow: 1 }} />

        <Typography variant="body2" color="text.secondary">
          {summary.entry_count} {summary.entry_count === 1 ? 'entry' : 'entries'}
        </Typography>

        <Chip
          size="small"
          color={over ? 'warning' : 'default'}
          icon={over ? <WarningIcon /> : undefined}
          label={
            over
              ? `${summary.total_calories} / ${summary.limit} kcal — over limit`
              : `${summary.total_calories} / ${summary.limit} kcal`
          }
        />
      </Box>

      <Divider />

      <List dense disablePadding>
        {entries.map((entry, index) => (
          <ListItem
            key={entry.id}
            divider={index < entries.length - 1}
            secondaryAction={
              <Stack direction="row" spacing={0.5}>
                <IconButton
                  edge="end"
                  size="small"
                  aria-label={`Edit ${entry.name}`}
                  onClick={() => onEdit(entry)}
                >
                  <EditIcon fontSize="small" />
                </IconButton>
                <IconButton
                  edge="end"
                  size="small"
                  aria-label={`Delete ${entry.name}`}
                  onClick={() => onDelete(entry)}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Stack>
            }
          >
            <ListItemText
              primary={entry.name}
              secondary={formatTime(entry.consumed_at)}
              sx={{ pr: 8 }}
            />
            <Typography variant="body2" sx={{ mr: 6, whiteSpace: 'nowrap' }}>
              {entry.calories} kcal
            </Typography>
          </ListItem>
        ))}
      </List>
    </Paper>
  )
}
