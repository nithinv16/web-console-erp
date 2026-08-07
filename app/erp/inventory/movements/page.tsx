// @ts-nocheck
'use client'

import React, { useEffect } from 'react'
import { Box, Typography, CircularProgress } from '@mui/material'
import { useRouter } from 'next/navigation'

export default function InventoryMovementsAliasPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace('/erp/inventory/stock-movements')
  }, [router])

  return (
    <Box sx={{ p: 3, display: 'flex', alignItems: 'center', gap: 2 }}>
      <CircularProgress size={24} />
      <Typography>Redirecting to Stock Movements…</Typography>
    </Box>
  )
}

