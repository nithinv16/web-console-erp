'use client'

/**
 * Business Intelligence Insights Page
 * 
 * Displays comprehensive business insights for decision-making
 * 
 * Requirements: 16.9
 */

import { useState } from 'react'
import {
  Container,
  Box,
  Typography,
  Paper,
  TextField,
  Button,
  Grid,
} from '@mui/material'
import { DatePicker } from '@mui/x-date-pickers/DatePicker'
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import dayjs, { type Dayjs } from 'dayjs'
import BusinessInsights from '@/components/reports/BusinessInsights'

export default function BusinessInsightsPage() {
  const [companyId, setCompanyId] = useState('') // In real app, get from auth context
  // The pickers use AdapterDayjs, so their value must be a Dayjs instance.
  // Holding native Date objects here made the adapter call `value.isValid()` on a
  // Date, throwing "a.isValid is not a function" and failing the production build
  // while prerendering this page.
  const [startDate, setStartDate] = useState<Dayjs | null>(() => dayjs().subtract(3, 'month'))
  const [endDate, setEndDate] = useState<Dayjs | null>(() => dayjs())
  const [applyFilters, setApplyFilters] = useState(false)

  const handleApplyFilters = () => {
    setApplyFilters(!applyFilters)
  }

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <Container maxWidth="xl">
        <Box py={4}>
          <Typography variant="h4" gutterBottom>
            Business Intelligence Insights
          </Typography>
          <Typography variant="body1" color="text.secondary" paragraph>
            Actionable insights to drive business decisions
          </Typography>

          {/* Filters */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} md={4}>
                <DatePicker
                  label="Start Date"
                  value={startDate}
                  onChange={(newValue) => setStartDate(newValue)}
                  slotProps={{
                    textField: {
                      fullWidth: true,
                    },
                  }}
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <DatePicker
                  label="End Date"
                  value={endDate}
                  onChange={(newValue) => setEndDate(newValue)}
                  slotProps={{
                    textField: {
                      fullWidth: true,
                    },
                  }}
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <Button
                  variant="contained"
                  fullWidth
                  onClick={handleApplyFilters}
                  sx={{ height: 56 }}
                >
                  Apply Filters
                </Button>
              </Grid>
            </Grid>
          </Paper>

          {/* Insights Component */}
          {companyId && (
            <BusinessInsights
              companyId={companyId}
              startDate={startDate ? startDate.toDate() : undefined}
              endDate={endDate ? endDate.toDate() : undefined}
            />
          )}

          {!companyId && (
            <Paper sx={{ p: 4, textAlign: 'center' }}>
              <Typography variant="body1" color="text.secondary">
                Please select a company to view insights
              </Typography>
            </Paper>
          )}
        </Box>
      </Container>
    </LocalizationProvider>
  )
}
