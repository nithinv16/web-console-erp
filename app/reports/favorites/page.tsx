// @ts-nocheck
/**
 * Report Favorites Page
 * 
 * Page for viewing and managing favorite reports
 * Requirements: 16.10
 */

'use client'

import React from 'react'
import { Box, Typography, Button } from '@mui/material'
import { ArrowBack } from '@mui/icons-material'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import ReportFavorites from '@/components/reports/ReportFavorites'

export default function ReportFavoritesPage() {
  const router = useRouter()

  const handleRunReport = (reportId: string, configuration: any) => {
    // Navigate to report execution page with saved configuration
    const params = new URLSearchParams({
      config: JSON.stringify(configuration),
    })
    router.push(`/reports/run/${reportId}?${params.toString()}`)
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <Button
          component={Link}
          href="/reports"
          startIcon={<ArrowBack />}
          sx={{ mr: 2 }}
        >
          Back to Reports
        </Button>
        <Typography variant="h4">
          Favorite Reports
        </Typography>
      </Box>

      <Typography variant="body2" color="text.secondary" paragraph>
        Quick access to your most-used reports with saved configurations
      </Typography>

      <ReportFavorites onRunReport={handleRunReport} />
    </Box>
  )
}
