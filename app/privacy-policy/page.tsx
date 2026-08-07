// @ts-nocheck
'use client'

import React, { useEffect, useState } from 'react'
import { Box, Typography, Paper, Alert, CircularProgress } from '@mui/material'
import ComplianceService, { PrivacyPolicyVersion } from '@/lib/services/compliance'

export default function PrivacyPolicyPage() {
  const [policy, setPolicy] = useState<PrivacyPolicyVersion | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const svc = new ComplianceService()
    const load = async () => {
      try {
        setLoading(true)
        setError(null)
        const current = await svc.getCurrentPrivacyPolicy()
        setPolicy(current)
      } catch (err: any) {
        setError(err.message || 'Failed to load privacy policy')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        Privacy Policy
      </Typography>

      {loading && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <CircularProgress size={24} />
          <Typography>Loading current policy...</Typography>
        </Box>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>
      )}

      {policy ? (
        <Paper sx={{ p: 3 }}>
          <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 2 }}>
            Version {policy.version} • Effective {new Date(policy.effective_date).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}
          </Typography>
          <Box sx={{ whiteSpace: 'pre-wrap' }}>
            {policy.content}
          </Box>
        </Paper>
      ) : (!loading && !error) ? (
        <Paper sx={{ p: 3 }}>
          <Alert severity="info">
            No published privacy policy version found. Please publish one under Settings → Compliance.
          </Alert>
        </Paper>
      ) : null}
    </Box>
  )
}

