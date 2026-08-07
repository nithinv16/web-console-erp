// @ts-nocheck
'use client'

/**
 * Cache Monitor Page
 * 
 * Displays cache statistics and management tools for administrators
 */

import { Container } from '@mui/material'
import { CacheMonitorDashboard } from '@/components/common/CacheMonitorDashboard'

export default function CacheMonitorPage() {
  return (
    <Container maxWidth="xl">
      <CacheMonitorDashboard />
    </Container>
  )
}
