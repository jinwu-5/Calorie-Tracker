import { Alert, Typography } from '@mui/material'

export default function ReportPage() {
  return (
    <>
      <Typography variant="h5" gutterBottom>
        Report
      </Typography>
      <Alert severity="info">The weekly report arrives in the next step.</Alert>
    </>
  )
}
