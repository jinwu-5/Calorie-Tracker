import TrendingDownIcon from '@mui/icons-material/TrendingDown'
import TrendingFlatIcon from '@mui/icons-material/TrendingFlat'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import {
  Alert,
  Box,
  Card,
  CardContent,
  CircularProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import { useEffect, useState } from 'react'
import { api } from '../api'
import type { Report } from '../types'

function StatCard({
  label,
  value,
  caption,
}: {
  label: string
  value: string
  caption?: string
}) {
  return (
    <Card variant="outlined" sx={{ flex: '1 1 240px' }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          {label}
        </Typography>
        <Typography variant="h4" component="p">
          {value}
        </Typography>
        {caption && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {caption}
          </Typography>
        )}
      </CardContent>
    </Card>
  )
}

export default function ReportPage() {
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .get<Report>('/api/admin/report')
      .then(setReport)
      .catch((err) => setError(err.message))
  }, [])

  if (error) return <Alert severity="error">{error}</Alert>
  if (!report) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    )
  }

  const counts = report.entry_counts
  const TrendIcon =
    counts.difference > 0 ? TrendingUpIcon : counts.difference < 0 ? TrendingDownIcon : TrendingFlatIcon
  const trendColor =
    counts.difference > 0 ? 'success.main' : counts.difference < 0 ? 'error.main' : 'text.secondary'

  return (
    <>
      <Typography variant="h5">Report</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        {report.period_start} to {report.period_end}, compared with the {report.window_days} days
        before
      </Typography>

      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 4 }}>
        <StatCard
          label={`Entries in the last ${report.window_days} days`}
          value={String(counts.last_7_days)}
          caption={`${counts.previous_7_days} the week before`}
        />

        <Card variant="outlined" sx={{ flex: '1 1 240px' }}>
          <CardContent>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              Change
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <TrendIcon sx={{ color: trendColor }} />
              <Typography variant="h4" component="p" sx={{ color: trendColor }}>
                {counts.difference > 0 ? '+' : ''}
                {counts.difference}
              </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {counts.percent_change === null
                ? 'No entries the week before'
                : `${counts.percent_change > 0 ? '+' : ''}${counts.percent_change}%`}
            </Typography>
          </CardContent>
        </Card>

        <StatCard
          label={`Average calories per user, last ${report.window_days} days`}
          value={report.average_calories_per_user.toLocaleString()}
          caption={`${report.average_calories_per_user_per_day} per day`}
        />
      </Box>

      <Typography variant="h6" gutterBottom>
        Per user
      </Typography>

      {report.per_user.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="text.secondary">
            Nobody logged an entry in the last {report.window_days} days.
          </Typography>
        </Paper>
      ) : (
        <Paper variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>User</TableCell>
                <TableCell align="right">Entries</TableCell>
                <TableCell align="right">Total calories</TableCell>
                <TableCell align="right">Average per day</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {report.per_user.map((row) => (
                <TableRow key={row.user_id}>
                  <TableCell>{row.user_name}</TableCell>
                  <TableCell align="right">{row.entry_count}</TableCell>
                  <TableCell align="right">{row.total_calories.toLocaleString()}</TableCell>
                  <TableCell align="right">{row.average_calories_per_day}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}

      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
        Averages count only users who logged something in the period.
      </Typography>
    </>
  )
}
