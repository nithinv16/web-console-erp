// @ts-nocheck
'use client'

import React, { useEffect } from 'react'
import { Box, Typography, CircularProgress } from '@mui/material'
import { useRouter } from 'next/navigation'

export default function AuthLoginAliasPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace('/login')
  }, [router])

  return (
    <Box sx={{ p: 3, display: 'flex', alignItems: 'center', gap: 2 }}>
      <CircularProgress size={24} />
      <Typography>Redirecting to login…</Typography>
    </Box>
  )
}

