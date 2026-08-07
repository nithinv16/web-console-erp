// @ts-nocheck
'use client'

import React, { useEffect, useState } from 'react'
import { Box, Typography, Button, Card, CardContent, Grid, Alert, Chip, LinearProgress } from '@mui/material'
import { useRouter } from 'next/navigation'
import ComplianceService from '@/lib/services/compliance'
import { createClient } from '@/lib/supabase'

interface LoanApplication {
  id: string
  status: 'draft' | 'submitted' | 'underwriting' | 'approved' | 'rejected' | 'disbursed'
  product_type: string
  requested_amount: number
  tenure_months: number
  created_at: string
}

export default function LoansDashboardPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [applications, setApplications] = useState<LoanApplication[]>([])
  const [policyVersion, setPolicyVersion] = useState<string | null>(null)

  useEffect(() => {
    const supabase = createClient()
    const compliance = new ComplianceService()

    const load = async () => {
      try {
        setLoading(true)
        setError(null)

        const policy = await compliance.getCurrentPrivacyPolicy()
        setPolicyVersion(policy?.version || null)

        const { data, error } = await supabase
          .from('loan_applications')
          .select('id,status,product_type,requested_amount,tenure_months,created_at')
          .order('created_at', { ascending: false })
          .limit(10)

        if (error && error.code !== '42P01') {
          throw error
        }
        setApplications(data || [])
      } catch (err: any) {
        setError(err.message || 'Failed to load loans dashboard')
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [])

  const getStatusColor = (status: LoanApplication['status']) => {
    switch (status) {
      case 'submitted': return 'info'
      case 'underwriting': return 'warning'
      case 'approved': return 'success'
      case 'rejected': return 'error'
      case 'disbursed': return 'success'
      default: return 'default'
    }
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h4">Loans</Typography>
          <Typography variant="body2" color="text.secondary">
            Apply for working capital aligned to your operations
          </Typography>
        </Box>
        <Button variant="contained" onClick={() => router.push('/finance/loans/apply')}>
          Apply Now
        </Button>
        <Button variant="outlined" sx={{ ml: 1 }} onClick={() => router.push('/finance/loans/offers')}>
          View Offers
        </Button>
      </Box>

      {loading && (
        <Box sx={{ mb: 2 }}>
          <LinearProgress />
        </Box>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>
      )}

      {policyVersion && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Current Privacy Policy Version: {policyVersion}
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Restock Credit for Retailers
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Short-tenure revolving credit aligned to inventory cycles.
              </Typography>
              <Button variant="outlined" onClick={() => router.push('/finance/loans/apply?product=restock_credit')}>
                Apply
              </Button>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Supply-chain Credit for Manufacturers
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Purchase order financing and raw material procurement support.
              </Typography>
              <Button variant="outlined" onClick={() => router.push('/finance/loans/apply?product=supply_chain_credit')}>
                Apply
              </Button>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Box sx={{ mt: 4 }}>
        <Typography variant="h6" gutterBottom>
          Recent Applications
        </Typography>
        {applications.length === 0 ? (
          <Alert severity="info">No applications found</Alert>
        ) : (
          <Grid container spacing={2}>
            {applications.map(app => (
              <Grid item xs={12} md={6} key={app.id}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Box>
                        <Typography variant="subtitle1">{app.product_type}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          Requested: ₹{(app.requested_amount || 0).toLocaleString()} • Tenure: {app.tenure_months} months
                        </Typography>
                      </Box>
                      <Chip label={app.status.toUpperCase()} color={getStatusColor(app.status) as any} size="small" />
                    </Box>
                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
                      Applied on {new Date(app.created_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        )}
      </Box>
    </Box>
  )
}
