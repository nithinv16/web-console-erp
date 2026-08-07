// @ts-nocheck
'use client'

import { useState } from 'react'
import {
  Container,
  Typography,
  Box,
  Tabs,
  Tab,
  Paper
} from '@mui/material'
import AsyncReportHistory from '@/components/reports/AsyncReportHistory'
import AsyncReportProgress from '@/components/reports/AsyncReportProgress'

interface TabPanelProps {
  children?: React.ReactNode
  index: number
  value: number
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`report-tabpanel-${index}`}
      aria-labelledby={`report-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  )
}

export default function AsyncReportsPage() {
  const [tabValue, setTabValue] = useState(0)
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null)

  // TODO: Get these from auth context
  const userId = 'current-user-id'
  const companyId = 'current-company-id'

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue)
  }

  const handleViewDetails = (jobId: string) => {
    setSelectedJobId(jobId)
    setTabValue(1) // Switch to details tab
  }

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Typography variant="h4" gutterBottom>
        Async Report Generation
      </Typography>
      <Typography variant="body1" color="text.secondary" paragraph>
        View and manage your report generation jobs
      </Typography>

      <Paper sx={{ mt: 3 }}>
        <Tabs
          value={tabValue}
          onChange={handleTabChange}
          aria-label="report tabs"
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab label="Report History" />
          {selectedJobId && <Tab label="Job Details" />}
        </Tabs>

        <TabPanel value={tabValue} index={0}>
          <AsyncReportHistory
            userId={userId}
            companyId={companyId}
            onViewDetails={handleViewDetails}
          />
        </TabPanel>

        {selectedJobId && (
          <TabPanel value={tabValue} index={1}>
            <AsyncReportProgress
              jobId={selectedJobId}
              reportName="Report Details"
              autoRefresh={true}
              onComplete={(url) => {
                console.log('Report completed:', url)
              }}
              onError={(error) => {
                console.error('Report failed:', error)
              }}
            />
          </TabPanel>
        )}
      </Paper>
    </Container>
  )
}
