'use client'

/**
 * Job Queue Management Page
 * 
 * Allows administrators to monitor and manage background jobs
 * 
 * Requirements: 16.3 - Async processing for heavy operations
 */

import React from 'react'
import {
  Container,
  Typography,
  Box,
  Breadcrumbs,
  Link
} from '@mui/material'
import { Home as HomeIcon } from '@mui/icons-material'
import JobMonitor from '@/components/common/JobMonitor'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'

export default function JobsPage() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()

  if (!sellerId) {
    return (
      <Container>
        <Typography>Please select a company</Typography>
      </Container>
    )
  }

  return (
    <Container maxWidth="xl">
      <Box sx={{ mb: 4 }}>
        <Breadcrumbs sx={{ mb: 2 }}>
          <Link
            href="/dashboard"
            sx={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}
          >
            <HomeIcon sx={{ mr: 0.5 }} fontSize="small" />
            Dashboard
          </Link>
          <Link href="/settings" sx={{ textDecoration: 'none' }}>
            Settings
          </Link>
          <Typography color="text.primary">Background Jobs</Typography>
        </Breadcrumbs>

        <Typography variant="h4" gutterBottom>
          Background Jobs
        </Typography>
        <Typography variant="body1" color="textSecondary">
          Monitor and manage asynchronous background jobs including reports, imports, exports, and more.
        </Typography>
      </Box>

      <JobMonitor companyId={sellerId} autoRefresh refreshInterval={10000} />
    </Container>
  )
}
