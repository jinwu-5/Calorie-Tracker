import { Button, Paper, Stack, TextField } from '@mui/material'

export type DateRange = { from: string; to: string }

type Props = {
  value: DateRange
  onChange: (range: DateRange) => void
  children?: React.ReactNode
}

export default function DateRangeFilter({ value, onChange, children }: Props) {
  const invalid = Boolean(value.from && value.to && value.from > value.to)

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ alignItems: 'flex-start' }}
      >
        <TextField
          label="From"
          type="date"
          size="small"
          value={value.from}
          onChange={(event) => onChange({ ...value, from: event.target.value })}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          label="To"
          type="date"
          size="small"
          value={value.to}
          onChange={(event) => onChange({ ...value, to: event.target.value })}
          error={invalid}
          helperText={invalid ? 'Must be on or after the start date' : ' '}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        {children}
        <Button
          onClick={() => onChange({ from: '', to: '' })}
          disabled={!value.from && !value.to}
          sx={{ mt: 0.5 }}
        >
          Clear
        </Button>
      </Stack>
    </Paper>
  )
}
